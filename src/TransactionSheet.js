const TRANSACTION_HEADERS = ['Date', 'Account', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Remarks', 'Email ID'];
const DATE_COLUMN = TRANSACTION_HEADERS.indexOf('Date') + 1;
const EMAIL_ID_COLUMN = TRANSACTION_HEADERS.indexOf('Email ID') + 1;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm';
const DISPLAY_DATE_FORMAT = 'dd mmm yyyy  hh:mm';
const MONEY_FORMAT = '#,##0.00';
const TEXT_FORMAT = '@';
const COLUMN_WIDTHS = {
  'Date': 150,
  'Account': 90,
  'To / From': 280,
  'Direction': 80,
  'Amount': 110,
  'Type': 100,
  'Balance': 120,
  'Remarks': 320,
  'Email ID': 140
};
const HEADER_COLOR = '#1e5e3f';
const HEADER_FONT_COLOR = '#ffffff';
const FIRST_ROW_COLOR = '#ffffff';
const SECOND_ROW_COLOR = '#f1f6f3';
const MUTED_FONT_COLOR = '#9aa0a6';
const IN_FONT_COLOR = '#188038';
const OUT_FONT_COLOR = '#b3261e';

class TransactionSheet {
  constructor(spreadsheet, name) {
    this.sheet = spreadsheet.getSheetByName(name) || createTransactionsSheet(spreadsheet, name);
  }

  loggedEmailIds() {
    return new Set(textsBelowHeader(this.sheet, EMAIL_ID_COLUMN));
  }

  sortByDate() {
    if (this.dataRowCount() > 1) {
      this.sheet.getRange(2, 1, this.dataRowCount(), this.sheet.getLastColumn()).sort(DATE_COLUMN);
    }
  }

  dataRowCount() {
    return Math.max(this.sheet.getLastRow() - 1, 0);
  }

  append(transactions) {
    const logged = this.loggedEmailIds();
    const unlogged = transactions.filter(transaction => {
      const isNew = !logged.has(transaction.emailId);
      logged.add(transaction.emailId);
      return isNew;
    });
    if (unlogged.length === 0) {
      return;
    }
    const firstRow = firstAppendRow(this.sheet, unlogged.length);
    this.sheet.getRange(firstRow, EMAIL_ID_COLUMN, unlogged.length, 1).setNumberFormat(TEXT_FORMAT);
    this.sheet.getRange(firstRow, 1, unlogged.length, TRANSACTION_HEADERS.length).setValues(unlogged.map(transactionRowOf));
    this.sortByDate();
    this.format();
  }

  refresh(transactionOf) {
    let refreshed = 0;
    if (this.dataRowCount() > 0) {
      const range = this.sheet.getRange(2, 1, this.dataRowCount(), TRANSACTION_HEADERS.length);
      range.setValues(range.getValues().map(row => {
        const emailId = String(row[EMAIL_ID_COLUMN - 1]);
        const transaction = transactionOf(emailId);
        if (!transaction) {
          return row.map(value => typeof value === 'string' ? plainText(value) : value);
        }
        refreshed += 1;
        return transactionRowOf({ ...transaction, emailId });
      }));
      this.sortByDate();
    }
    this.format();
    return refreshed;
  }

  format() {
    const sheet = this.sheet;
    const table = sheet.getRange(1, 1, sheet.getMaxRows(), TRANSACTION_HEADERS.length);
    sheet.setFrozenRows(1);
    sheet.setHiddenGridlines(true);
    TRANSACTION_HEADERS.forEach((header, index) => sheet.setColumnWidth(index + 1, COLUMN_WIDTHS[header]));
    table.setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setFontWeight('bold').setFontColor(HEADER_FONT_COLOR);
    columnBelowHeader(sheet, 'Date').setNumberFormat(DISPLAY_DATE_FORMAT);
    ['Amount', 'Balance'].forEach(header => columnBelowHeader(sheet, header).setNumberFormat(MONEY_FORMAT));
    ['Account', 'Direction', 'Type'].forEach(header => columnBelowHeader(sheet, header).setHorizontalAlignment('center'));
    columnBelowHeader(sheet, 'Email ID').setFontColor(MUTED_FONT_COLOR);
    const banding = sheet.getBandings()[0] || table.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    banding.setRange(table).setHeaderRowColor(HEADER_COLOR).setFirstRowColor(FIRST_ROW_COLOR).setSecondRowColor(SECOND_ROW_COLOR);
    sheet.setConditionalFormatRules(highlightRules(sheet));
  }
}

function appendToYearTabs(spreadsheet, transactions) {
  const byYear = new Map();
  transactions.forEach(transaction => {
    const year = String(transaction.date.getFullYear());
    if (!byYear.has(year)) {
      byYear.set(year, []);
    }
    byYear.get(year).push(transaction);
  });
  byYear.forEach((yearTransactions, year) => new TransactionSheet(spreadsheet, year).append(yearTransactions));
}

function createTransactionsSheet(spreadsheet, name) {
  const sheet = spreadsheet.insertSheet(name);
  sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setValues([TRANSACTION_HEADERS]);
  return sheet;
}

function columnBelowHeader(sheet, header) {
  return sheet.getRange(2, TRANSACTION_HEADERS.indexOf(header) + 1, sheet.getMaxRows() - 1, 1);
}

function columnLetterOf(header) {
  return String.fromCharCode('A'.charCodeAt(0) + TRANSACTION_HEADERS.indexOf(header));
}

function highlightRules(sheet) {
  const rows = sheet.getRange(2, 1, sheet.getMaxRows() - 1, TRANSACTION_HEADERS.length);
  const amounts = columnBelowHeader(sheet, 'Amount');
  const type = columnLetterOf('Type');
  const direction = columnLetterOf('Direction');
  return [
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(`=$${type}2="TRANSFER"`)
      .setFontColor(MUTED_FONT_COLOR).setItalic(true).setRanges([rows]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(`=$${direction}2="IN"`)
      .setFontColor(IN_FONT_COLOR).setBold(true).setRanges([amounts]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(`=$${direction}2="OUT"`)
      .setFontColor(OUT_FONT_COLOR).setRanges([amounts]).build()
  ];
}

function transactionRowOf(transaction) {
  return [
    transaction.date,
    plainText(transaction.account),
    plainText(transaction.counterparty),
    transaction.direction,
    transaction.amount,
    transaction.type,
    transaction.balance,
    plainText(transaction.remarks),
    transaction.emailId
  ];
}
