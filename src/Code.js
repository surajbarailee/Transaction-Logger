/** Entry points. Run these from the Apps Script editor; sync() is also the nightly trigger. */

const MY_WALLETS = ['9800000001', '9800000002'];
const SYNC_DAYS = 7;        // cron covers a week, so a missed night heals itself
const HISTORY_DAYS = 730;   // how far back backfill() and audit() reach when given no start date

function sync() {
  const sheet = txnSheet();
  const today = midnight(new Date());
  Logger.log('added ' + importRange(sheet, new Date(today.getTime() - (SYNC_DAYS - 1) * DAY), new Date(today.getTime() + DAY)));
}

/** History import. One Gmail query for the whole range. If it is killed by the 6 min cap, run it
 *  again - the end of the range defaults to the oldest row already in the sheet, so it resumes. */
function backfill(start, end) {
  const sheet = txnSheet();
  const logged = loggedDates(sheet);
  const from = midnight(start ? new Date(start) : new Date(Date.now() - HISTORY_DAYS * DAY));
  const to = end ? midnight(new Date(end))
    : new Date(midnight(new Date(logged.length ? Math.min.apply(null, logged) : Date.now())).getTime() + DAY);

  const added = importRange(sheet, from, to);
  Logger.log('added ' + added + ' in ' + stamp(from) + '..' + stamp(to) +
    (added ? ' - run backfill() again to continue past the cap' : ', nothing older left'));
}

function importRange(sheet, from, to) {
  const seen = loggedIds(sheet);
  let added = 0;
  eachEmailPage(NABIL_FROM, from, to, page => { added += logMessages(page, sheet, seen); });
  return added;
}

/** Read-only check that every alert email in the range made it into the sheet. Writes nothing. */
function audit(start) {
  const seen = loggedIds(txnSheet());
  const from = midnight(start ? new Date(start) : new Date(Date.now() - HISTORY_DAYS * DAY));

  let total = 0, missing = 0;
  eachEmailPage(NABIL_FROM, from, new Date(Date.now() + DAY), page => page.forEach(msg => {
    total++;
    if (seen.has(msg.getId())) return;
    missing++;
    // UNPARSED means the regex missed a real alert - that is a bug, not a gap.
    const why = parseNabil(msg.getPlainBody()) ? 'UNLOGGED' : 'UNPARSED';
    if (missing <= 20) Logger.log(why + ' ' + msg.getDate() + ' ' + msg.getId());
  }));
  Logger.log(total + ' emails matched, ' + (total - missing) + ' logged, ' + missing + ' missing');
}

function test() {
  Logger.log(testNabil() === 0 ? 'all passed' : 'FAILURES above');
}
