const GMAIL_PAGE_SIZE = 100;
const SEARCH_PADDING_MS = 24 * 60 * 60 * 1000;

class GmailMessageReader {
  constructor(senders) {
    this.senders = senders.map(sender => sender.trim().toLowerCase()).filter(sender => sender);
  }

  messagesBetween(start, end) {
    if (this.senders.length === 0) {
      return [];
    }
    return withoutDuplicates(this.search(start, end))
      .filter(message => this.accepts(message, start, end))
      .sort((first, second) => first.getDate() - second.getDate());
  }

  search(start, end) {
    const query = this.queryFor(start, end);
    const messages = [];
    for (let offset = 0; ; offset += GMAIL_PAGE_SIZE) {
      const threads = GmailApp.search(query, offset, GMAIL_PAGE_SIZE);
      if (threads.length === 0) {
        return messages;
      }
      GmailApp.getMessagesForThreads(threads).forEach(thread => {
        thread.forEach(message => messages.push(message));
      });
    }
  }

  queryFor(start, end) {
    const senders = this.senders.map(sender => 'from:' + sender).join(' ');
    return 'in:anywhere {' + senders + '}' +
      ' after:' + epochSeconds(start.getTime() - SEARCH_PADDING_MS) +
      ' before:' + epochSeconds(end.getTime() + SEARCH_PADDING_MS);
  }

  accepts(message, start, end) {
    const date = message.getDate();
    return date >= start && date < end && this.isKnownSender(addressOf(message.getFrom()));
  }

  isKnownSender(address) {
    return this.senders.some(sender => address === sender || address.endsWith('@' + sender));
  }
}

function epochSeconds(milliseconds) {
  return Math.floor(milliseconds / 1000);
}

function addressOf(from) {
  const angled = /<(.+)>/.exec(from);
  return (angled ? angled[1] : from).trim().toLowerCase();
}

function withoutDuplicates(messages) {
  const byId = new Map(messages.map(message => [message.getId(), message]));
  return Array.from(byId.values());
}
