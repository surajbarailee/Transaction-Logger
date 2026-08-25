/** One day in, rows out. The only thing that writes transactions - cron and backfill both
 *  go through here, so they cannot drift apart. */

function runDay(date, sheet, seen) {
  date = midnight(date || new Date());
  // Passed in when looping, so a backfill does not re-read the sheet once per day.
  sheet = sheet || txnSheet();
  seen = seen || loggedIds(sheet);

  const rows = [];
  fetchEmails(NABIL_FROM, date, new Date(date.getTime() + DAY)).forEach(msg => {
    const id = msg.getId();
    if (seen.has(id)) return;
    const t = parseNabil(msg.getPlainBody());
    if (!t) return;
    seen.add(id);
    rows.push([t.date, t.account, t.counterparty, t.direction, t.amount, t.type, t.balance, t.raw, id]);
  });

  appendRows(sheet, rows);
  if (rows.length) Logger.log(stamp(date) + ': added ' + rows.length);
  return rows.length;
}
