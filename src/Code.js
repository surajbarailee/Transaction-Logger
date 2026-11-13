const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LOOKBACK_DAYS = 7;
const MONTHLY_LOOKBACK_DAYS = 31;
const HISTORY_YEARS = 10;
const FIRST_RUN_CHUNK_DAYS = 30;
const FIRST_RUN_TIME_BUDGET_MS = 5 * 60 * 1000;
const FIRST_RUN_PROGRESS_KEY = 'firstTimeRunReachedDate';
const DAILY_RUN_HOUR = 1;
const MONTHLY_RUN_DAY = 1;
const MONTHLY_RUN_HOUR = 3;
const TRANSACTION_SENDERS = ['txn-alert@nabilbank.com'];
const OWN_WALLETS = ['9800000001', '9800000002'];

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
  const progress = PropertiesService.getScriptProperties();
  const historyStart = yearsAgo(HISTORY_YEARS);
  const deadline = Date.now() + FIRST_RUN_TIME_BUDGET_MS;
  let end = new Date(progress.getProperty(FIRST_RUN_PROGRESS_KEY) || Date.now());
  while (end > historyStart && Date.now() < deadline) {
    const start = new Date(Math.max(end.getTime() - FIRST_RUN_CHUNK_DAYS * DAY_MS, historyStart.getTime()));
    logTransactionsBetween(start, end);
    progress.setProperty(FIRST_RUN_PROGRESS_KEY, start.toISOString());
    end = start;
  }
  transactionSheet().sortByDate();
  if (end > historyStart) {
    Logger.log('Reached %s. Run firstTimeRun again to continue.', end);
    return;
  }
  progress.deleteProperty(FIRST_RUN_PROGRESS_KEY);
  Logger.log('Finished. Every alert since %s has been read.', historyStart);
}

function logLastDays(days) {
  const end = new Date();
  logTransactionsBetween(new Date(end.getTime() - days * DAY_MS), end);
}

function logTransactionsBetween(start, end) {
  const sheet = transactionSheet();
  const logged = sheet.loggedEmailIds();
  const unlogged = new GmailMessageReader(TRANSACTION_SENDERS)
    .messagesBetween(start, end)
    .filter(message => !logged.has(message.getId()));
  const transactions = transactionsFrom(unlogged, new NabilAlertParser(OWN_WALLETS));
  sheet.append(transactions);
  Logger.log('Added %s of %s unlogged alerts from %s to %s', transactions.length, unlogged.length, start, end);
}

function transactionsFrom(messages, parser) {
  const transactions = [];
  messages.forEach(message => {
    const transaction = parser.parse(message.getPlainBody());
    if (transaction) {
      transactions.push({ ...transaction, emailId: message.getId() });
    } else {
      Logger.log('Could not read the alert from %s: %s', message.getDate(), message.getSubject());
    }
  });
  return transactions;
}

function transactionSheet() {
  return new TransactionSheet(SpreadsheetApp.getActive());
}

function yearsAgo(years) {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date;
}
