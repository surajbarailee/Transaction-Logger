/** The sheet: schema, reads, writes. Nothing here knows about Gmail or about any bank. */

const SHEET_NAME = 'Transactions';
const HEADERS = ['Date', 'Account', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Remarks', 'Message ID'];
// Derived, never hardcoded - inserting a column used to silently break the dedupe read.
const COL = name => String.fromCharCode(65 + HEADERS.indexOf(name));
const ID_COL = HEADERS.indexOf('Message ID') + 1;

function txnSheet() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Run setup() first.');
  return sheet;
}

/** The Message ID column is the record of what has been imported. One range read, never a per-row lookup. */
function loggedIds(sheet) {
  const last = sheet.getLastRow();
  return new Set(last > 1 ? sheet.getRange(2, ID_COL, last - 1, 1).getValues().map(r => String(r[0])) : []);
}

function loggedDates(sheet) {
  const last = sheet.getLastRow();
  return last > 1 ? sheet.getRange(2, 1, last - 1, 1).getValues().map(r => r[0].getTime()) : [];
}

/** One setValues per call - never appendRow in a loop. */
function appendRows(sheet, rows) {
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange(COL('Date') + '2:' + COL('Date')).setNumberFormat('yyyy-mm-dd hh:mm');
  ['Amount', 'Balance'].forEach(c => sheet.getRange(COL(c) + '2:' + COL(c)).setNumberFormat('#,##0.00'));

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
