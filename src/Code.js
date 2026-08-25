/** Entry points. Run these from the Apps Script editor; sync() is also the nightly trigger. */

const MY_WALLETS = ['9800000001', '9800000002'];
const SYNC_DAYS = 7;        // cron re-runs a week, so a missed night heals itself
const HISTORY_DAYS = 730;   // how far back backfill() and audit() reach when given no date

function sync() {
  const sheet = txnSheet();
  const seen = loggedIds(sheet);
  const today = midnight(new Date());

  let added = 0;
  for (let i = 0; i < SYNC_DAYS; i++) added += runDay(new Date(today.getTime() - i * DAY), sheet, seen);
  Logger.log('added ' + added);
}

/** History import, run by hand until it says complete. Walks backwards from the oldest row already
 *  in the sheet, so a run killed by the 6 min cap resumes instead of restarting at today. */
function backfill(from) {
  const sheet = txnSheet();
  const seen = loggedIds(sheet);
  const logged = loggedDates(sheet);

  let cursor = midnight(new Date(logged.length ? Math.min.apply(null, logged) : Date.now()));
  const stop = midnight(from ? new Date(from) : new Date(Date.now() - HISTORY_DAYS * DAY));

  const deadline = Date.now() + 4.5 * 60 * 1000;  // stop cleanly before Apps Script kills the run at 6
  let added = 0;
  while (cursor >= stop && Date.now() < deadline) {
    added += runDay(cursor, sheet, seen);
    cursor = new Date(cursor.getTime() - DAY);
  }

  Logger.log(cursor < stop
    ? 'backfill complete back to ' + stamp(stop) + ', added ' + added
    : 'added ' + added + ', reached ' + stamp(cursor) + ' - run backfill() again');
}

/** Read-only check that every alert email since `from` made it into the sheet. Writes nothing. */
function audit(from) {
  const seen = loggedIds(txnSheet());
  const start = midnight(from ? new Date(from) : new Date(Date.now() - HISTORY_DAYS * DAY));

  let total = 0, missing = 0;
  fetchEmails(NABIL_FROM, start, new Date(Date.now() + DAY)).forEach(msg => {
    total++;
    if (seen.has(msg.getId())) return;
    missing++;
    // UNPARSED means the regex missed a real alert - that is a bug, not a gap.
    const why = parseNabil(msg.getPlainBody()) ? 'UNLOGGED' : 'UNPARSED';
    if (missing <= 20) Logger.log(why + ' ' + msg.getDate() + ' ' + msg.getId());
  });
  Logger.log(total + ' emails matched, ' + (total - missing) + ' logged, ' + missing + ' missing');
}

function test() {
  Logger.log(testNabil() === 0 ? 'all passed' : 'FAILURES above');
}
