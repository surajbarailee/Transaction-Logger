const DAILY_RUN_HOUR = 1;
const TRIGGER_HANDLER = 'run';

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
  Logger.log('run() at %s', new Date());
}
