const OWN_NAME_SHORTEST_PREFIX = 8;

class Owner {
  constructor(wallets, accounts, name) {
    this.wallets = wallets;
    this.accounts = accounts.filter(account => account.trim() !== '');
    this.name = name.trim().toUpperCase();
  }

  hasWallet(number) {
    return this.wallets.includes(number);
  }

  isIn(counterparty) {
    const text = counterparty.toUpperCase().trim();
    return this.accounts.some(account => text.includes(account)) || (this.name !== '' && text.includes(this.name)) || this.endsWithNamePrefix(text);
  }

  endsWithNamePrefix(text) {
    for (let length = this.name.length - 1; length >= OWN_NAME_SHORTEST_PREFIX; length--) {
      if (text.endsWith(this.name.slice(0, length))) {
        return true;
      }
    }
    return false;
  }
}
