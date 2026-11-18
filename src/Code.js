const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LOOKBACK_DAYS = 7;
const MONTHLY_LOOKBACK_DAYS = 31;
const HISTORY_YEARS = 10;
const DAILY_RUN_HOUR = 1;
const MONTHLY_RUN_DAY = 1;
const MONTHLY_RUN_HOUR = 3;
const LOCK_WAIT_MS = 2 * 60 * 1000;
const TRANSACTION_WORDS = ['debited', 'credited', 'transaction', 'txn', 'fund transfer', 'NPR', 'Rs', 'payment', 'receipt', 'wallet'];
const OWN_WALLETS = ['9800000001', '9800000002'];

function parsersByDomain() {
  return new Map([
    ['nabilbank.com', new NabilAlertParser(OWN_WALLETS)]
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
    Logger.log(`Re-read ${waiting.length} waiting emails: ${statusCounts(waiting)}.`);
  });
}

function scanSenders() {
  const senders = new SenderTab(SpreadsheetApp.getActive());
  if (!hasHistoryProgress('scanSenders')) {
    withScriptLock(() => senders.clearCounts());
  }
  const reader = GmailMessageReader.containingAnyOf(TRANSACTION_WORDS);
  const finished = walkHistory('scanSenders', (start, end) => {
    const messages = reader.messagesBetween(start, end);
    withScriptLock(() => senders.record(messages));
  });
  if (finished) {
    Logger.log('Finished. %s senders are listed in the Senders tab.', senders.senderCount());
  }
}

function logLastDays(days) {
  const end = new Date();
  logTransactionsBetween(new Date(end.getTime() - days * DAY_MS), end);
}

function logTransactionsBetween(start, end) {
  withScriptLock(() => {
    const spreadsheet = SpreadsheetApp.getActive();
    const raw = new RawEmailTab(spreadsheet);
    const known = raw.emailIds();
    const emails = GmailMessageReader.fromSenders(new SenderTab(spreadsheet).tickedSenders())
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
    const transaction = parser.parse(email.text);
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
