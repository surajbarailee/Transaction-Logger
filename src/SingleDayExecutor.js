/** Messages in, rows out. The only thing that writes transactions - cron, backfill and a
 *  single-day re-run all go through here, so they cannot drift apart. */

function logMessages(messages, sheet, seen) {
  const rows = [];
  messages.forEach(msg => {
    const id = msg.getId();
    if (seen.has(id)) return;
    const t = parseNabil(msg.getPlainBody());
    if (!t) return;
    seen.add(id);
    rows.push([t.date, t.account, t.counterparty, t.direction, t.amount, t.type, t.balance, t.raw, id]);
  });
  appendRows(sheet, rows);
  return rows.length;
}

/** Re-run a single day, e.g. after fixing the parser. Defaults to today. */
function runDay(date) {
  const day = midnight(date ? new Date(date) : new Date());
  const sheet = txnSheet();
  const added = logMessages(fetchEmails(NABIL_FROM, day, new Date(day.getTime() + DAY)), sheet, loggedIds(sheet));
  Logger.log(stamp(day) + ': added ' + added);
}
