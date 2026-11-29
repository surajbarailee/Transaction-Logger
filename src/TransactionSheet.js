const SPENDING_TAB = { name: 'Spending', direction: 'OUT', headers: ['Date', 'Amount', 'Source', 'Paid to', 'Type', 'Remarks', 'Email ID'] };
const INCOME_TAB = { name: 'Income', direction: 'IN', headers: ['Date', 'Amount', 'Account', 'From', 'Type', 'Remarks', 'Email ID'] };
const TRANSACTION_TABS = [SPENDING_TAB, INCOME_TAB];
const TRANSACTION_COLUMN_WIDTHS = [150, 110, 90, 280, 100, 320, 140];
const TRANSACTION_COLUMN_COUNT = TRANSACTION_COLUMN_WIDTHS.length;
const DATE_COLUMN = 1;
const AMOUNT_COLUMN = 2;
const ACCOUNT_COLUMN = 3;
const TYPE_COLUMN = 5;
const EMAIL_ID_COLUMN = 7;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm';
const DISPLAY_DATE_FORMAT = 'dd mmm yyyy  hh:mm';
const MONEY_FORMAT = '#,##0.00';
const TEXT_FORMAT = '@';
const HEADER_COLOR = '#1e5e3f';
const HEADER_FONT_COLOR = '#ffffff';
const FIRST_ROW_COLOR = '#ffffff';
const SECOND_ROW_COLOR = '#f1f6f3';
const MUTED_FONT_COLOR = '#9aa0a6';

class TransactionSheet {
  constructor(spreadsheet, tab) {
    this.sheet = spreadsheet.getSheetByName(tab.name) || createTransactionsSheet(spreadsheet, tab);
  }

  loggedEmailIds() {
    return new Set(textsBelowHeader(this.sheet, EMAIL_ID_COLUMN));
  }

  transactions() {
    if (this.dataRowCount() === 0) {
      return [];
    }
    return this.sheet.getRange(2, 1, this.dataRowCount(), TYPE_COLUMN).getValues()
      .map(([date, amount, account, , type]) => ({ date, amount: Number(amount) || 0, account, type }));
  }

  sortByDate() {
    if (this.dataRowCount() > 1) {
      this.sheet.getRange(2, 1, this.dataRowCount(), this.sheet.getLastColumn()).sort({ column: DATE_COLUMN, ascending: false });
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
    this.sheet.getRange(firstRow, 1, unlogged.length, TRANSACTION_COLUMN_COUNT).setValues(unlogged.map(transactionRowOf));
    this.sortByDate();
    this.format();
  }

  refresh(transactionOf) {
    let refreshed = 0;
    if (this.dataRowCount() > 0) {
      const range = this.sheet.getRange(2, 1, this.dataRowCount(), TRANSACTION_COLUMN_COUNT);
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
    const table = sheet.getRange(1, 1, sheet.getMaxRows(), TRANSACTION_COLUMN_COUNT);
    sheet.setFrozenRows(1);
    sheet.setHiddenGridlines(true);
    TRANSACTION_COLUMN_WIDTHS.forEach((width, index) => sheet.setColumnWidth(index + 1, width));
    table.setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.getRange(1, 1, 1, TRANSACTION_COLUMN_COUNT).setFontWeight('bold').setFontColor(HEADER_FONT_COLOR);
    columnBelowHeader(sheet, DATE_COLUMN).setNumberFormat(DISPLAY_DATE_FORMAT);
    columnBelowHeader(sheet, AMOUNT_COLUMN).setNumberFormat(MONEY_FORMAT);
    [ACCOUNT_COLUMN, TYPE_COLUMN].forEach(column => columnBelowHeader(sheet, column).setHorizontalAlignment('center'));
    columnBelowHeader(sheet, EMAIL_ID_COLUMN).setFontColor(MUTED_FONT_COLOR);
    const banding = sheet.getBandings()[0] || table.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    banding.setRange(table).setHeaderRowColor(HEADER_COLOR).setFirstRowColor(FIRST_ROW_COLOR).setSecondRowColor(SECOND_ROW_COLOR);
    sheet.setConditionalFormatRules([transferRowsRule(sheet)]);
  }
}

function appendToTabs(spreadsheet, transactions) {
  TRANSACTION_TABS.forEach(tab => new TransactionSheet(spreadsheet, tab)
    .append(transactions.filter(transaction => transaction.direction === tab.direction)));
}

function createTransactionsSheet(spreadsheet, tab) {
  const sheet = spreadsheet.insertSheet(tab.name);
  sheet.getRange(1, 1, 1, tab.headers.length).setValues([tab.headers]);
  return sheet;
}

function columnBelowHeader(sheet, column) {
  return sheet.getRange(2, column, sheet.getMaxRows() - 1, 1);
}

function transferRowsRule(sheet) {
  const typeLetter = String.fromCharCode('A'.charCodeAt(0) + TYPE_COLUMN - 1);
  return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(`=$${typeLetter}2="TRANSFER"`)
    .setFontColor(MUTED_FONT_COLOR).setItalic(true)
    .setRanges([sheet.getRange(2, 1, sheet.getMaxRows() - 1, TRANSACTION_COLUMN_COUNT)]).build();
}

function transactionRowOf(transaction) {
  return [
    transaction.date,
    transaction.amount,
    plainText(transaction.account),
    plainText(transaction.counterparty),
    transaction.type,
    plainText(transaction.remarks),
    transaction.emailId
  ];
}
