const GMAIL_PAGE_SIZE = 100;
const SEARCH_PADDING_MS = 24 * 60 * 60 * 1000;
const WORD_SEARCH_EXCLUSIONS = '-in:spam -in:sent -in:chats';

class GmailMessageReader {
  static fromSenders(senders) {
    const addresses = senders.map(sender => sender.trim().toLowerCase()).filter(sender => sender);
    const criteria = addresses.length === 0 ? '' : '{' + addresses.map(address => 'from:' + address).join(' ') + '}';
    return new GmailMessageReader(criteria, address => addresses.some(sender => address === sender || address.endsWith('@' + sender)));
  }

  static containingAnyOf(words) {
    const criteria = '{' + words.map(word => '"' + word + '"').join(' ') + '} ' + WORD_SEARCH_EXCLUSIONS;
    return new GmailMessageReader(criteria, () => true);
  }

  constructor(criteria, acceptsSender) {
    this.criteria = criteria;
    this.acceptsSender = acceptsSender;
  }

  messagesBetween(start, end) {
    if (!this.criteria) {
      return [];
    }
    return withoutDuplicates(this.search(start, end))
      .filter(message => this.accepts(message, start, end))
      .sort((first, second) => first.getDate() - second.getDate());
  }

  search(start, end) {
    const query = this.queryFor(start, end);
    const messages = [];
    for (let offset = 0; ; ) {
      const threads = GmailApp.search(query, offset, GMAIL_PAGE_SIZE);
      if (threads.length === 0) {
        return messages;
      }
      GmailApp.getMessagesForThreads(threads).forEach(thread => {
        thread.forEach(message => messages.push(message));
      });
      offset += threads.length;
    }
  }

  queryFor(start, end) {
    return 'in:anywhere ' + this.criteria +
      ' after:' + epochSeconds(start.getTime() - SEARCH_PADDING_MS) +
      ' before:' + epochSeconds(end.getTime() + SEARCH_PADDING_MS);
  }

  accepts(message, start, end) {
    const date = message.getDate();
    return date >= start && date < end && this.acceptsSender(addressOf(message.getFrom()));
  }
}

function epochSeconds(milliseconds) {
  return Math.floor(milliseconds / 1000);
}

function addressOf(from) {
  const angled = /<(.+)>/.exec(from);
  return (angled ? angled[1] : from).trim().toLowerCase();
}

function domainOf(address) {
  return address.slice(address.lastIndexOf('@') + 1);
}

function displayNameOf(from) {
  const named = /^\s*"?([^"<]*?)"?\s*</.exec(from);
  return named ? named[1].trim() : '';
}

function withoutDuplicates(messages) {
  const byId = new Map(messages.map(message => [message.getId(), message]));
  return Array.from(byId.values());
}
