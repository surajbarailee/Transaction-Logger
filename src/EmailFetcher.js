/** Gmail: a sender and a date window in, messages out. Knows nothing about banks or the sheet. */

// Chunk size we ask for. Gmail caps a single search at an undocumented number and may return
// fewer than asked, so the walk below never treats a short page as the end.
const PAGE = 100;
const DAY = 86400000;

const stamp = d => Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy/MM/dd');
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** One Gmail query for the whole window. fn is called per page so the caller can write as it
 *  goes - a run killed by the 6 min execution cap keeps everything it already handled. */
function eachEmailPage(from, start, end, fn) {
  const query = from + ' after:' + stamp(start) + ' before:' + stamp(end);
  for (let offset = 0; ; ) {
    const threads = GmailApp.search(query, offset, PAGE);
    if (!threads.length) break;
    offset += threads.length;
    const messages = [];
    threads.forEach(thread => thread.getMessages().forEach(msg => messages.push(msg)));
    fn(messages);
  }
}

function fetchEmails(from, start, end) {
  const all = [];
  eachEmailPage(from, start, end, page => page.forEach(msg => all.push(msg)));
  return all;
}
