const DAILY_RUN_HOUR = 1;
const TRIGGER_HANDLER = 'run';
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const TRANSACTION_SENDERS = ['txn-alert@nabilbank.com'];
const OWN_WALLETS = ['9800000001', '9800000002'];

function installTrigger() {
  removeTriggersFor(TRIGGER_HANDLER);
  ScriptApp.newTrigger(TRIGGER_HANDLER)
    .timeBased()
    .atHour(DAILY_RUN_HOUR)
    .everyDays(1)
    .create();
}

function removeTriggersFor(handlerName) {
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === handlerName)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function run() {
  const end = new Date();
  const start = new Date(end.getTime() - LOOKBACK_MS);
  const sheet = new TransactionSheet(SpreadsheetApp.getActive());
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
