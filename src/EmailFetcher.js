/** Gmail: a sender and a date window in, messages out. Knows nothing about banks or the sheet. */

const PAGE = 100;  // GmailApp.search caps a single call well below a busy day's worth of alerts
const DAY = 86400000;

const stamp = d => Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy/MM/dd');
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

function fetchEmails(from, start, end) {
  const query = from + ' after:' + stamp(start) + ' before:' + stamp(end);
  const messages = [];
  for (let offset = 0; ; offset += PAGE) {
    const threads = GmailApp.search(query, offset, PAGE);
    if (!threads.length) break;
    threads.forEach(thread => thread.getMessages().forEach(msg => messages.push(msg)));
    if (threads.length < PAGE) break;
  }
  return messages;
}
