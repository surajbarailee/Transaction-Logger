const DAILY_RUN_HOUR = 1;
const TRIGGER_HANDLER = 'run';
const LOOKBACK_MS = 24 * 60 * 60 * 1000;
const TRANSACTION_SENDERS = ['txn-alert@nabilbank.com'];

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
  const messages = new GmailMessageReader(TRANSACTION_SENDERS).messagesBetween(start, end);
  Logger.log('%s messages from %s to %s', messages.length, start, end);
}
