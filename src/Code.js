/** Bank alert emails -> Google Sheet. Personal, single user. Extractors live in their own files. */

const SHEET_NAME = 'Transactions';
const HEADERS = ['Date', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Raw Details', 'Message ID'];
const MY_WALLETS = ['9800000001', '9800000002'];
const PAGE = 100;  // GmailApp.search caps a single call well below a full backfill

/** Column H is the record of what has been imported. One range read, never a per-row lookup. */
function loggedIds(sheet) {
  const last = sheet.getLastRow();
  return new Set(last > 1 ? sheet.getRange(2, 8, last - 1, 1).getValues().map(r => String(r[0])) : []);
}

function txnSheet() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Run setup() first.');
  return sheet;
}

function sync() {
  const sheet = txnSheet();
  const seen = loggedIds(sheet);

  // Paged, and written per page: a backfill that hits the 6 min cap keeps what it already found.
  let added = 0;
  for (let start = 0; ; start += PAGE) {
    const threads = GmailApp.search(NABIL_SEARCH, start, PAGE);
    if (!threads.length) break;

    const rows = [];
    threads.forEach(thread => {
      thread.getMessages().forEach(msg => {
        const id = msg.getId();
        if (seen.has(id)) return;
        const t = parseNabil(msg.getPlainBody());
        if (!t) return;
        seen.add(id);
        rows.push([t.date, t.counterparty, t.direction, t.amount, t.type, t.balance, t.raw, id]);
      });
    });

    if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    added += rows.length;
    if (threads.length < PAGE) break;
  }
  Logger.log('added ' + added);
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange('A2:A').setNumberFormat('yyyy-mm-dd hh:mm');
  sheet.getRange('D2:D').setNumberFormat('#,##0.00');
  sheet.getRange('F2:F').setNumberFormat('#,##0.00');

  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'sync')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sync').timeBased().atHour(1).everyDays(1).create();
  Logger.log('setup done, daily sync trigger at 01:00');
}

function reset() {
  const sheet = txnSheet();
  const last = sheet.getLastRow();
  if (last > 1) sheet.deleteRows(2, last - 1);
  Logger.log('cleared ' + Math.max(last - 1, 0) + ' rows');
}

/** Read-only check that every alert email in NABIL_SEARCH made it into the sheet. Writes nothing. */
function audit() {
  const seen = loggedIds(txnSheet());
  let total = 0, missing = 0;

  for (let start = 0; ; start += PAGE) {
    const threads = GmailApp.search(NABIL_SEARCH, start, PAGE);
    if (!threads.length) break;
    threads.forEach(thread => {
      thread.getMessages().forEach(msg => {
        total++;
        if (seen.has(msg.getId())) return;
        missing++;
        // UNPARSED means the regex missed a real alert - that is a bug, not a gap.
        const why = parseNabil(msg.getPlainBody()) ? 'UNLOGGED' : 'UNPARSED';
        if (missing <= 20) Logger.log(why + ' ' + msg.getDate() + ' ' + msg.getId());
      });
    });
    if (threads.length < PAGE) break;
  }

  Logger.log(total + ' emails matched, ' + (total - missing) + ' logged, ' + missing + ' missing');
}

function test() {
  Logger.log(testNabil() === 0 ? 'all passed' : 'FAILURES above');
}
