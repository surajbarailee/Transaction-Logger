const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LOOKBACK_DAYS = 7;
const MONTHLY_LOOKBACK_DAYS = 31;
const HISTORY_YEARS = 10;
const DAILY_RUN_HOUR = 1;
const MONTHLY_RUN_DAY = 1;
const MONTHLY_RUN_HOUR = 3;
const LOCK_WAIT_MS = 2 * 60 * 1000;
const TRANSACTION_SENDERS = [
  'txn-alert@nabilbank.com',
  'nabil-noreply@nabilbank.com',
  'donotreply@esewa.com.np',
  'donot_reply@nimb.com.np',
  'info@nimb.com.np',
  'info@nibl.com.np'
];

function parsersByDomain() {
  const owner = new Owner(OWN_WALLETS, OWN_ACCOUNTS, OWN_NAME);
  const nimb = new NimbAlertParser(owner);
  return new Map([
    ['nabilbank.com', new NabilAlertParser(owner)],
    ['esewa.com.np', new EsewaParser(owner)],
    ['nimb.com.np', nimb],
    ['nibl.com.np', nimb]
  ]);
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('dailyRun').timeBased().everyDays(1).atHour(DAILY_RUN_HOUR).create();
  ScriptApp.newTrigger('monthlyRun').timeBased().onMonthDay(MONTHLY_RUN_DAY).atHour(MONTHLY_RUN_HOUR).create();
}

function dailyRun() {
  logLastDays(DAILY_LOOKBACK_DAYS);
}

function monthlyRun() {
  logLastDays(MONTHLY_LOOKBACK_DAYS);
}

function firstTimeRun() {
  if (walkHistory('firstTimeRun', logTransactionsBetween)) {
    withScriptLock(() => writeSpendingSummary(SpreadsheetApp.getActive()));
    Logger.log('Finished. Every email since %s has been read.', yearsAgo(HISTORY_YEARS));
  }
}

function parseRaw() {
  withScriptLock(() => {
    const spreadsheet = SpreadsheetApp.getActive();
    const raw = new RawEmailTab(spreadsheet);
    const waiting = raw.waitingEmails();
    appendToYearTabs(spreadsheet, parseEmails(waiting));
    raw.updateStatuses(waiting);
    writeSpendingSummary(spreadsheet);
    Logger.log(`Re-read ${waiting.length} waiting emails: ${statusCounts(waiting)}.`);
  });
}

function reparseYearTabs() {
  withScriptLock(() => {
    const spreadsheet = SpreadsheetApp.getActive();
    const emails = new RawEmailTab(spreadsheet).emailsById();
    const parsers = parsersByDomain();
    yearTabsOf(spreadsheet).forEach(sheet => {
      const year = sheet.getName();
      const refreshed = new TransactionSheet(spreadsheet, year).refresh(emailId => {
        const email = emails.get(emailId);
        const parser = email && parsers.get(domainOf(email.sender));
        const transaction = parser ? transactionIn(email, parser) : null;
        return transaction && String(transaction.date.getFullYear()) === year ? transaction : null;
      });
      Logger.log(`${year}: refreshed ${refreshed} rows from their saved emails.`);
    });
    writeSpendingSummary(spreadsheet);
  });
}

function yearTabsOf(spreadsheet) {
  return spreadsheet.getSheets().filter(sheet => /^\d{4}$/.test(sheet.getName()));
}

function logLastDays(days) {
  const end = new Date();
  logTransactionsBetween(new Date(end.getTime() - days * DAY_MS), end);
  withScriptLock(() => writeSpendingSummary(SpreadsheetApp.getActive()));
}

function logTransactionsBetween(start, end) {
  withScriptLock(() => {
    const spreadsheet = SpreadsheetApp.getActive();
    const raw = new RawEmailTab(spreadsheet);
    const known = raw.emailIds();
    const emails = GmailMessageReader.fromSenders(TRANSACTION_SENDERS)
      .messagesBetween(start, end)
      .filter(message => !known.has(message.getId()))
      .map(rawEmailOf);
    appendToYearTabs(spreadsheet, parseEmails(emails));
    raw.append(emails);
    Logger.log(`${emails.length} new emails from ${start} to ${end}: ${statusCounts(emails)}.`);
  });
}

function withScriptLock(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(LOCK_WAIT_MS);
  try {
    work();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function parseEmails(emails) {
  const parsers = parsersByDomain();
  const transactions = [];
  emails.forEach(email => {
    const parser = parsers.get(domainOf(email.sender));
    const transaction = parser ? transactionIn(email, parser) : null;
    email.status = statusOf(parser, transaction);
    if (transaction) {
      transactions.push({ ...transaction, emailId: email.emailId });
    }
  });
  return transactions;
}

function transactionIn(email, parser) {
  try {
    const transaction = parser.parse(email.text, email.date);
    return transaction && isValidDate(transaction.date) ? transaction : null;
  } catch (error) {
    Logger.log(`Could not parse email ${email.emailId} from ${email.sender}: ${error}`);
    return null;
  }
}

function isValidDate(value) {
  return value instanceof Date && !isNaN(value);
}

function statusOf(parser, transaction) {
  if (!parser) {
    return NO_PARSER_YET;
  }
  return transaction ? PARSED : NOT_RECOGNISED;
}

function statusCounts(emails) {
  return [PARSED, NOT_RECOGNISED, NO_PARSER_YET]
    .map(status => `${emails.filter(email => email.status === status).length} ${status.toLowerCase()}`)
    .join(', ');
}
