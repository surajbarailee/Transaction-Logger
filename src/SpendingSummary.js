const SUMMARY_SHEET_NAME = 'Monthly spending';
const SUMMARY_ACCOUNTS = ['Nabil', 'eSewa', 'NIMB'];
const SUMMARY_USD_ACCOUNT = 'NIMB USD';
const SUMMARY_HEADERS = ['Month', ...SUMMARY_ACCOUNTS, 'Total (NPR)', 'NIMB (USD)'];
const SUMMARY_MONTH_FORMAT = 'mmm yyyy';
const SUMMARY_NPR_FORMAT = '#,##0';
const SUMMARY_USD_FORMAT = '#,##0.00';
const SUMMARY_COLUMN_WIDTH = 120;
const SUMMARY_HIGH_SPENDING_COLOR = '#e67c73';

function writeSpendingSummary(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(SUMMARY_SHEET_NAME) || createSummarySheet(spreadsheet);
  const rows = spendingRows(yearTabsOf(spreadsheet).flatMap(transactionsInTab));
  sheet.clearContents();
  sheet.getRange(1, 1, 1, SUMMARY_HEADERS.length).setValues([SUMMARY_HEADERS]);
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, SUMMARY_HEADERS.length).setValues(rows);
  }
  formatSummary(sheet, rows.length);
}

function spendingRows(transactions) {
  const months = new Map();
  transactions
    .filter(transaction => transaction.direction === 'OUT' && transaction.type === 'PAYMENT' && transaction.date instanceof Date)
    .forEach(transaction => {
      const key = transaction.date.getFullYear() * 12 + transaction.date.getMonth();
      const month = months.get(key) || new Map();
      month.set(transaction.account, (month.get(transaction.account) || 0) + transaction.amount);
      months.set(key, month);
    });
  return [...months.keys()].sort((first, second) => second - first).map(key => {
    const month = months.get(key);
    const amounts = SUMMARY_ACCOUNTS.map(account => month.get(account) || 0);
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    return [new Date(Math.floor(key / 12), key % 12, 1), ...amounts, total, month.get(SUMMARY_USD_ACCOUNT) || 0];
  });
}

function transactionsInTab(sheet) {
  const rowCount = Math.max(sheet.getLastRow() - 1, 0);
  if (rowCount === 0) {
    return [];
  }
  return sheet.getRange(2, 1, rowCount, TRANSACTION_HEADERS.indexOf('Type') + 1).getValues()
    .map(([date, account, , direction, amount, type]) => ({ date, account, direction, amount: Number(amount) || 0, type }));
}

function createSummarySheet(spreadsheet) {
  const sheet = spreadsheet.insertSheet(SUMMARY_SHEET_NAME, 0);
  sheet.setFrozenRows(1);
  sheet.setHiddenGridlines(true);
  sheet.setColumnWidths(1, SUMMARY_HEADERS.length, SUMMARY_COLUMN_WIDTH);
  return sheet;
}

function formatSummary(sheet, rowCount) {
  const width = SUMMARY_HEADERS.length;
  const totalColumn = SUMMARY_HEADERS.indexOf('Total (NPR)') + 1;
  const table = sheet.getRange(1, 1, rowCount + 1, width);
  sheet.getRange(1, 1, 1, width).setFontWeight('bold').setFontColor(HEADER_FONT_COLOR).setHorizontalAlignment('center');
  const banding = sheet.getBandings()[0] || table.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  banding.setRange(table).setHeaderRowColor(HEADER_COLOR).setFirstRowColor(FIRST_ROW_COLOR).setSecondRowColor(SECOND_ROW_COLOR);
  if (rowCount === 0) {
    return;
  }
  sheet.getRange(2, 1, rowCount, 1).setNumberFormat(SUMMARY_MONTH_FORMAT).setHorizontalAlignment('left');
  sheet.getRange(2, 2, rowCount, totalColumn - 1).setNumberFormat(SUMMARY_NPR_FORMAT);
  sheet.getRange(2, width, rowCount, 1).setNumberFormat(SUMMARY_USD_FORMAT);
  const totals = sheet.getRange(2, totalColumn, rowCount, 1).setFontWeight('bold');
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .setGradientMinpoint(FIRST_ROW_COLOR)
      .setGradientMaxpoint(SUMMARY_HIGH_SPENDING_COLOR)
      .setRanges([totals])
      .build()
  ]);
}
