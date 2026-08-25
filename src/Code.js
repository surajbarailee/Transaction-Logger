/** Nabil Bank transaction alerts -> Google Sheet. Personal, single user. */

const SHEET_NAME = 'Transactions';
const HEADERS = ['Date', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Raw Details', 'Message ID'];
const SEARCH = 'from:txn-alert@nabilbank.com newer_than:7d';
const MY_WALLETS = ['9800000001', '9800000002'];

// Fields in order: date, time, Debit/Credit, amount, balance, remarks.
// Remarks have no closing delimiter; the boilerplate footer terminates them, end-of-string is the fallback.
const TXN = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (Debit|Credit) ([\d,]+\.\d{2}) ([\d,]+\.\d{2}) (.*?)(?:\s*Enjoy advanced|$)/;

/** Pure: plain-text email body -> row object, or null. A second bank means a second parser like this one. */
function parse(body) {
  const m = TXN.exec(String(body).replace(/\s+/g, ' ').trim());
  if (!m) return null;

  const [, ymd, hm, kind, amount, balance, rawRemarks] = m;
  const [y, mo, d] = ymd.split('-').map(Number);
  const [hh, mi] = hm.split(':').map(Number);
  const remarks = rawRemarks.replace(/[,\s]+$/, '');

  return Object.assign({
    date: new Date(y, mo - 1, d, hh, mi),
    // Credit is unverified against a real email; layout assumed identical to Debit.
    direction: kind === 'Credit' ? 'IN' : 'OUT',
    amount: Number(amount.replace(/,/g, '')),
    balance: Number(balance.replace(/,/g, '')),
    raw: remarks
  }, classify(remarks));
}

function classify(remarks) {
  // MPAY FPQR,<ref>,<MERCHANT>[,<my own note>] - stop at the comma, the note is not part of the merchant.
  const qr = /^MPAY FPQR,[^,]*,([^,]+)/.exec(remarks);
  if (qr) return { counterparty: qr[1].trim(), type: 'PAYMENT' };

  const esewa = /^eSewa Load (\d{10})/.exec(remarks);
  if (esewa) {
    const phone = esewa[1];
    return MY_WALLETS.indexOf(phone) >= 0
      ? { counterparty: 'eSewa wallet (own) ' + phone, type: 'TRANSFER' }
      : { counterparty: 'eSewa ' + phone, type: 'PAYMENT' };
  }

  return { counterparty: remarks.slice(0, 60), type: 'PAYMENT' };
}

function sync() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Run setup() first.');

  const last = sheet.getLastRow();
  const seen = new Set(
    last > 1 ? sheet.getRange(2, 8, last - 1, 1).getValues().map(r => String(r[0])) : []
  );

  const rows = [];
  GmailApp.search(SEARCH, 0, 100).forEach(thread => {
    thread.getMessages().forEach(msg => {
      const id = msg.getId();
      if (seen.has(id)) return;
      const t = parse(msg.getPlainBody());
      if (!t) return;
      seen.add(id);
      rows.push([t.date, t.counterparty, t.direction, t.amount, t.type, t.balance, t.raw, id]);
    });
  });

  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
  Logger.log('added ' + rows.length);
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
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  const last = sheet.getLastRow();
  if (last > 1) sheet.deleteRows(2, last - 1);
  Logger.log('cleared ' + Math.max(last - 1, 0) + ' rows');
}

function test() {
  const email = r => 'Transaction Date Transaction Type Transaction Amount Available Balance Remarks   2026-08-23 14:13 Debit ' + r + '  Enjoy advanced account and payment features of nBank';
  const cases = [
    ['QR merchant', email('6,720.00 45,995.00 MPAY FPQR,000000001Us4,SAMPLE  STORE PVT LTD,'), 'SAMPLE STORE PVT LTD', 'PAYMENT', 6720, 'OUT'],
    ['QR with note', email('250.00 45,745.00 MPAY FPQR,112233Ab,SAMPLE PHARMACY,mouthwash'), 'SAMPLE PHARMACY', 'PAYMENT', 250, 'OUT'],
    ['eSewa other', email('100.00 45,715.00 eSewa Load 9800000003, 000000002'), 'eSewa 9800000003', 'PAYMENT', 100, 'OUT'],
    ['eSewa own', email('500.00 45,215.00 eSewa Load 9800000001, 000000003'), 'eSewa wallet (own) 9800000001', 'TRANSFER', 500, 'OUT'],
    ['unrecognised', email('110.00 45,715.00 MPAY  NIBLNPKT;00000000000001,00000000000009,trans'), 'MPAY NIBLNPKT;00000000000001,00000000000009,trans'.slice(0, 60), 'PAYMENT', 110, 'OUT'],
    ['credit', 'Transaction Date Transaction Type Transaction Amount Available Balance Remarks   2026-08-24 09:05 Credit 12,000.00 45,715.00 Salary NABIL', 'Salary NABIL', 'PAYMENT', 12000, 'IN']
  ];

  let failed = 0;
  cases.forEach(([name, body, counterparty, type, amount, direction]) => {
    const t = parse(body);
    if (!t) { failed++; Logger.log(name + ': parse returned null'); return; }
    const bad = [];
    if (t.counterparty !== counterparty) bad.push('counterparty=' + t.counterparty);
    if (t.type !== type) bad.push('type=' + t.type);
    if (t.amount !== amount) bad.push('amount=' + t.amount);
    if (t.direction !== direction) bad.push('direction=' + t.direction);
    if (bad.length) { failed++; Logger.log(name + ': ' + bad.join(', ')); }
  });
  Logger.log(cases.length - failed + '/' + cases.length + ' passed');
}
