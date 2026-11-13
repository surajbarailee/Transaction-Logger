const TRANSACTIONS_SHEET_NAME = 'Transactions';
const TRANSACTION_HEADERS = ['Date', 'Account', 'To / From', 'Direction', 'Amount', 'Type', 'Balance', 'Remarks', 'Email ID'];
const DATE_COLUMN = TRANSACTION_HEADERS.indexOf('Date') + 1;
const EMAIL_ID_COLUMN = TRANSACTION_HEADERS.indexOf('Email ID') + 1;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm';
const MONEY_FORMAT = '#,##0.00';
const TEXT_FORMAT = '@';

class TransactionSheet {
  constructor(spreadsheet) {
    this.sheet = spreadsheet.getSheetByName(TRANSACTIONS_SHEET_NAME) || createTransactionsSheet(spreadsheet);
  }

  loggedEmailIds() {
    if (this.dataRowCount() === 0) {
      return new Set();
    }
    const ids = this.sheet.getRange(2, EMAIL_ID_COLUMN, this.dataRowCount(), 1).getValues();
    return new Set(ids.map(([id]) => String(id)));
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
    if (transactions.length === 0) {
      return;
    }
    const firstRow = this.sheet.getLastRow() + 1;
    this.sheet.getRange(firstRow, EMAIL_ID_COLUMN, transactions.length, 1).setNumberFormat(TEXT_FORMAT);
    this.sheet.getRange(firstRow, 1, transactions.length, TRANSACTION_HEADERS.length).setValues(transactions.map(rowOf));
  }
}

function createTransactionsSheet(spreadsheet) {
  const sheet = spreadsheet.insertSheet(TRANSACTIONS_SHEET_NAME);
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

function rowOf(transaction) {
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
