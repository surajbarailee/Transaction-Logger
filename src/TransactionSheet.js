const TRANSACTION_HEADERS = ['Date', 'Account', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Remarks', 'Email ID'];
const DATE_COLUMN = TRANSACTION_HEADERS.indexOf('Date') + 1;
const EMAIL_ID_COLUMN = TRANSACTION_HEADERS.indexOf('Email ID') + 1;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm';
const MONEY_FORMAT = '#,##0.00';
const TEXT_FORMAT = '@';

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
  sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setValues([TRANSACTION_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  columnBelowHeader(sheet, 'Date').setNumberFormat(DATE_FORMAT);
  columnBelowHeader(sheet, 'Amount').setNumberFormat(MONEY_FORMAT);
  columnBelowHeader(sheet, 'Balance').setNumberFormat(MONEY_FORMAT);
  return sheet;
}

function columnBelowHeader(sheet, header) {
  return sheet.getRange(2, TRANSACTION_HEADERS.indexOf(header) + 1, sheet.getMaxRows() - 1, 1);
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
