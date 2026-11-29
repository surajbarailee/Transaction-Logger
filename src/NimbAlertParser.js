const NIMB_ALERT = /Your a\/c \S+ has been (Debited|Credited) by ([A-Z]{3}) ([\d,]*\.\d{2}) on (\d{2})([A-Z][a-z]{2})(\d{2}) (\d{2}):(\d{2}):(\d{2})\.?\s*(?:<br>\s*)?The transaction detail is (.*?)\.?\s*(?:<br>\s*)?Available Balance on \S+ \S+ is [A-Z]{3} ([\d,]*\.\d{2})/;
const NIMB_ESEWA_LOAD = /^ESEWA,\d+,(\d{10})/;
const NIMB_INCOMING_IPS = /^IPS I\/W/;
const NIMB_COUNTERPARTIES = [
  [/^CASH WD REV/, () => 'Cash withdrawal reversal'],
  [/^CASH WD/, () => 'Cash withdrawal'],
  [/^ATM CHRG/, () => 'ATM charge'],
  [/^PUR REV/, () => 'Card refund'],
  [/^PUR CHG (.+)$/, match => `Card fee, ${match[1]}`],
  [/^PUR (.+)$/, match => match[1]],
  [/^IPS I\/W([^#]*)#AC\d/, match => match[1]],
  [/^IPS I\/W[^#]*#([^#]+)/, match => match[1]],
  [/^CIPS[^#]*\bQR\b[^#]*#[^#]*#([^#]+)/, match => match[1]],
  [/^CIPS([^#]+)/, match => match[1]],
  [/^XFR From (.+?) TID/, match => match[1]],
  [/^(?:Load Khalti|KHALTI WALLET TOP UP FOR )(\d{10})/, match => `Khalti wallet ${match[1]}`],
  [/^(.*?TOP ?UP\b.*?\d{10})/i, match => match[1]],
  [/^FT,\d+,([^,]+),/, match => `Fund transfer, ${match[1]}`],
  [/^\d+,([A-Z]{4}NP\w{2});(\d+),\d+,(.*)$/, match => `${bankNameOf(match[1])} a/c ${match[2]} ${match[3]}`],
  [/RenewMBanking/, () => 'Mobile banking renewal'],
  [/^([A-Z]{4}NP\w{2})-\d+:\1:FPY:IBFT/, match => `${bankNameOf(match[1])} transfer`],
  [/REMIT|EMT|\bIME\b|GME/, () => 'Remittance']
];

class NimbAlertParser {
  constructor(owner) {
    this.owner = owner;
  }

  parse(body) {
    const match = NIMB_ALERT.exec(body.replace(/\s+/g, ' '));
    if (!match) {
      return null;
    }
    const [, kind, currency, amount, day, month, year, hours, minutes, seconds, details, balance] = match;
    const direction = kind === 'Credited' ? 'IN' : 'OUT';
    return {
      date: localDate(2000 + Number(year), month, Number(day), Number(hours), Number(minutes), Number(seconds)),
      account: currency === 'NPR' ? 'NIMB' : `NIMB ${currency}`,
      direction,
      amount: amountFrom(amount),
      balance: amountFrom(balance),
      remarks: details,
      ...this.counterpartyOf(details, direction)
    };
  }

  counterpartyOf(details, direction) {
    const walletLoad = NIMB_ESEWA_LOAD.exec(details);
    if (walletLoad) {
      return this.owner.hasWallet(walletLoad[1]) ? asTransfer('Own eSewa wallet ' + walletLoad[1]) : asPayment('eSewa ' + walletLoad[1]);
    }
    if (direction === 'OUT' && NIMB_INCOMING_IPS.test(details)) {
      return asPayment('IPS fee');
    }
    const named = namedCounterparty(details, NIMB_COUNTERPARTIES);
    if (named) {
      return this.owner.isIn(named) ? asTransfer(named) : asPayment(named);
    }
    return asPayment(details.slice(0, UNKNOWN_COUNTERPARTY_LENGTH));
  }
}
