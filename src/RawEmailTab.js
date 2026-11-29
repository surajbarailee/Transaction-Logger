const RAW_SHEET_NAME = 'Raw emails';
const RAW_HEADERS = ['Date', 'Sender', 'Subject', 'Status', 'Email ID', 'Text'];
const RAW_STATUS_COLUMN = RAW_HEADERS.indexOf('Status') + 1;
const RAW_EMAIL_ID_COLUMN = RAW_HEADERS.indexOf('Email ID') + 1;
const RAW_TEXT_LIMIT = 49000;
const RAW_ROW_HEIGHT = 21;
const PARSED = 'Parsed';
const NOT_RECOGNISED = 'Not recognised';
const NO_PARSER_YET = 'No parser yet';

class RawEmailTab {
  constructor(spreadsheet) {
    this.sheet = spreadsheet.getSheetByName(RAW_SHEET_NAME) || createRawSheet(spreadsheet);
  }

  emailIds() {
    return new Set(textsBelowHeader(this.sheet, RAW_EMAIL_ID_COLUMN));
  }

  waitingEmails() {
    return this.emails().filter(email => email.status !== PARSED);
  }

  emailsById() {
    return new Map(this.emails().map(email => [email.emailId, email]));
  }

  emails() {
    if (this.dataRowCount() === 0) {
      return [];
    }
    return this.sheet.getRange(2, 1, this.dataRowCount(), RAW_HEADERS.length).getValues()
      .map(([date, sender, subject, status, emailId, text], index) =>
        ({ row: index + 2, date, sender: String(sender), subject, status, emailId: String(emailId), text: String(text) }));
  }

  append(emails) {
    if (emails.length === 0) {
      return;
    }
    const firstRow = firstAppendRow(this.sheet, emails.length);
    this.sheet.getRange(firstRow, RAW_EMAIL_ID_COLUMN, emails.length, 1).setNumberFormat(TEXT_FORMAT);
    this.sheet.getRange(firstRow, 1, emails.length, RAW_HEADERS.length).setValues(emails.map(rawRowOf));
    this.sheet.setRowHeightsForced(firstRow, emails.length, RAW_ROW_HEIGHT);
  }

  updateStatuses(emails) {
    if (emails.length === 0) {
      return;
    }
    const statuses = this.sheet.getRange(2, RAW_STATUS_COLUMN, this.dataRowCount(), 1).getValues();
    emails.forEach(email => {
      statuses[email.row - 2] = [email.status];
    });
    this.sheet.getRange(2, RAW_STATUS_COLUMN, statuses.length, 1).setValues(statuses);
  }

  dataRowCount() {
    return Math.max(this.sheet.getLastRow() - 1, 0);
  }
}

function createRawSheet(spreadsheet) {
  const sheet = spreadsheet.insertSheet(RAW_SHEET_NAME);
  sheet.getRange(1, 1, 1, RAW_HEADERS.length).setValues([RAW_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange(2, 1, sheet.getMaxRows() - 1, 1).setNumberFormat(DATE_FORMAT);
  return sheet;
}

function rawEmailOf(message) {
  return {
    date: message.getDate(),
    sender: addressOf(message.getFrom()),
    subject: message.getSubject(),
    emailId: message.getId(),
    text: message.getPlainBody().slice(0, RAW_TEXT_LIMIT)
  };
}

function rawRowOf(email) {
  return [
    email.date,
    plainText(email.sender),
    plainText(email.subject),
    email.status,
    email.emailId,
    plainText(email.text)
  ];
}
