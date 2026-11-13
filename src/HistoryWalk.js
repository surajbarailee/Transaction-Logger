const HISTORY_CHUNK_DAYS = 30;
const HISTORY_TIME_BUDGET_MS = 5 * 60 * 1000;

function walkHistory(runnerName, visitRange) {
  const progress = PropertiesService.getScriptProperties();
  const progressKey = historyProgressKey(runnerName);
  const historyStart = yearsAgo(HISTORY_YEARS);
  const deadline = Date.now() + HISTORY_TIME_BUDGET_MS;
  let end = new Date(progress.getProperty(progressKey) || Date.now());
  while (end > historyStart && Date.now() < deadline) {
    const start = new Date(Math.max(end.getTime() - HISTORY_CHUNK_DAYS * DAY_MS, historyStart.getTime()));
    visitRange(start, end);
    progress.setProperty(progressKey, start.toISOString());
    end = start;
  }
  if (end > historyStart) {
    Logger.log('Reached %s. Run %s again to continue.', end, runnerName);
    return false;
  }
  progress.deleteProperty(progressKey);
  return true;
}

function hasHistoryProgress(runnerName) {
  return PropertiesService.getScriptProperties().getProperty(historyProgressKey(runnerName)) !== null;
}

function historyProgressKey(runnerName) {
  return runnerName + 'ReachedDate';
}

function yearsAgo(years) {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date;
}
