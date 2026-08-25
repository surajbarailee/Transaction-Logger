/** Gmail: a sender and a date window in, messages out. Knows nothing about banks or the sheet. */

const PAGE = 100;  // GmailApp.search caps a single call, so one query is still walked in pages
const DAY = 86400000;

const stamp = d => Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy/MM/dd');
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** One Gmail query for the whole window. fn is called per page so the caller can write as it
 *  goes - a run killed by the 6 min execution cap keeps everything it already handled. */
function eachEmailPage(from, start, end, fn) {
  const query = from + ' after:' + stamp(start) + ' before:' + stamp(end);
  for (let offset = 0; ; offset += PAGE) {
    const threads = GmailApp.search(query, offset, PAGE);
    if (!threads.length) break;
    const messages = [];
    threads.forEach(thread => thread.getMessages().forEach(msg => messages.push(msg)));
    fn(messages);
    if (threads.length < PAGE) break;
  }
}

function fetchEmails(from, start, end) {
  const all = [];
  eachEmailPage(from, start, end, page => page.forEach(msg => all.push(msg)));
  return all;
}
