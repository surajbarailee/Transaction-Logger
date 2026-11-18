const SENDERS_SHEET_NAME = 'Senders';
const SENDER_HEADERS = ['Sender', 'Name', 'Emails', 'Latest subject', 'First seen', 'Last seen', 'Transactions?'];
const SENDER_TICK_COLUMN = SENDER_HEADERS.indexOf('Transactions?') + 1;
const SENDER_DAY_FORMAT = 'yyyy-mm-dd';

class SenderTab {
  constructor(spreadsheet) {
    this.sheet = spreadsheet.getSheetByName(SENDERS_SHEET_NAME) || createSendersSheet(spreadsheet);
  }

  record(messages) {
    if (messages.length === 0) {
      return;
    }
    const senders = this.read();
    messages.forEach(message => tallySender(senders, message));
    this.write(senders);
  }

  clearCounts() {
    const senders = this.read();
    senders.forEach(sender => Object.assign(sender, { emails: 0, subject: '', first: null, last: null }));
    this.write(senders);
  }

  senderCount() {
    return this.dataRowCount();
  }

  tickedSenders() {
    const ticked = Array.from(this.read().values())
      .filter(sender => sender.isTransaction)
      .map(sender => sender.address);
    if (ticked.length === 0) {
      throw new Error('No sender is ticked in the Senders tab.');
    }
    return ticked;
  }

  read() {
    const senders = new Map();
    if (this.dataRowCount() === 0) {
      return senders;
    }
    this.sheet.getRange(2, 1, this.dataRowCount(), SENDER_HEADERS.length).getValues()
      .forEach(([address, name, emails, subject, first, last, isTransaction]) => {
        senders.set(address, {
          address,
          name,
          emails: Number(emails) || 0,
          subject,
          first: first || null,
          last: last || null,
          isTransaction: isTransaction === true
        });
      });
    return senders;
  }

  write(senders) {
    const rows = Array.from(senders.values())
      .sort((first, second) => second.emails - first.emails)
      .map(senderRowOf);
    if (rows.length === 0) {
      return;
    }
    this.sheet.getRange(2, SENDER_TICK_COLUMN, rows.length, 1).insertCheckboxes();
    this.sheet.getRange(2, 1, rows.length, SENDER_HEADERS.length).setValues(rows);
  }

  dataRowCount() {
    return Math.max(this.sheet.getLastRow() - 1, 0);
  }
}

function createSendersSheet(spreadsheet) {
  const sheet = spreadsheet.insertSheet(SENDERS_SHEET_NAME);
  sheet.getRange(1, 1, 1, SENDER_HEADERS.length).setValues([SENDER_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  ['First seen', 'Last seen'].forEach(header => {
    sheet.getRange(2, SENDER_HEADERS.indexOf(header) + 1, sheet.getMaxRows() - 1, 1).setNumberFormat(SENDER_DAY_FORMAT);
  });
  return sheet;
}

function tallySender(senders, message) {
  const from = message.getFrom();
  const address = addressOf(from);
  const date = message.getDate();
  const sender = senders.get(address) ||
    { address, name: displayNameOf(from), emails: 0, subject: '', first: null, last: null, isTransaction: false };
  sender.emails += 1;
  if (!sender.first || date < sender.first) {
    sender.first = date;
  }
  if (!sender.last || date >= sender.last) {
    sender.last = date;
    sender.subject = message.getSubject();
  }
  senders.set(address, sender);
}

function senderRowOf(sender) {
  return [
    plainText(sender.address),
    plainText(sender.name),
    sender.emails,
    plainText(sender.subject),
    sender.first || '',
    sender.last || '',
    sender.isTransaction
  ];
}
