const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LOOKBACK_DAYS = 7;
const MONTHLY_LOOKBACK_DAYS = 31;
const HISTORY_YEARS = 10;
const DAILY_RUN_HOUR = 1;
const MONTHLY_RUN_DAY = 1;
const MONTHLY_RUN_HOUR = 3;
const TRANSACTION_SENDERS = ['txn-alert@nabilbank.com'];
const TRANSACTION_WORDS = ['debited', 'credited', 'transaction', 'txn', 'fund transfer', 'NPR', 'Rs', 'payment', 'receipt', 'wallet'];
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
  const finished = walkHistory('firstTimeRun', logTransactionsBetween);
  transactionSheet().sortByDate();
  if (finished) {
    Logger.log('Finished. Every alert since %s has been read.', yearsAgo(HISTORY_YEARS));
  }
}

function scanSenders() {
  const senders = new SenderTab(SpreadsheetApp.getActive());
  if (!hasHistoryProgress('scanSenders')) {
    senders.clearCounts();
  }
  const reader = GmailMessageReader.containingAnyOf(TRANSACTION_WORDS);
  const finished = walkHistory('scanSenders', (start, end) => senders.record(reader.messagesBetween(start, end)));
  if (finished) {
    Logger.log('Finished. %s senders are listed in the Senders tab.', senders.senderCount());
  }
}

function logLastDays(days) {
  const end = new Date();
  logTransactionsBetween(new Date(end.getTime() - days * DAY_MS), end);
}

function logTransactionsBetween(start, end) {
  const sheet = transactionSheet();
  const logged = sheet.loggedEmailIds();
  const unlogged = GmailMessageReader.fromSenders(TRANSACTION_SENDERS)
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
