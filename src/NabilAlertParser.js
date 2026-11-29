const NABIL_ALERT = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (Debit|Credit) ([\d,]+\.\d{2}) ([\d,]+\.\d{2}) (.*?)(?:\s*Enjoy advanced|$)/;
const NABIL_QR_PAYMENT = /^MPAY FPQR,[^,]*,([^,]+)/;
const NABIL_ESEWA_LOAD = /^eSewa Load (\d{10})/;
const NABIL_FIXED_DEPOSIT = /Tran for funding A[-/]c (\d+)|^(\d+) *:? *Closure Proceeds/;
const NABIL_COUNTERPARTIES = [
  [/^MPAY ([A-Z]{4}NP\w{2});(\d+)(?:,\d+,(.*))?$/, match => `${bankNameOf(match[1])} a/c ${match[2]} ${match[3] || ''}`],
  [/^MPAY NABIL,\d+,\d+,(.+)$/, match => match[1]],
  [/^MPAY ([^,]+),(?:MOB,\d+|\d+,MOB)$/, match => `Topup ${match[1]}`],
  [/RenewMBanking/, () => 'Mobile banking renewal'],
  [/^FON:IBFT:\d+:\d+:[A-Z]{4}NP\w{2}:([A-Z]{4}NP\w{2}):(.+)$/, match => `${bankNameOf(match[1])}, ${match[2]}`],
  [/^Cips-\(\d+-(\d+)-(.*)$/, match => `a/c ${match[1]} ${match[2]}`],
  [/^Load Wallet Khalti (\d{10})/, match => `Khalti wallet ${match[1]}`],
  [/^NQR-\d+,(?:.*?-)?([^-]+?) NQR-/, match => match[1]]
];

class NabilAlertParser {
  constructor(owner) {
    this.owner = owner;
  }

  parse(body) {
    const match = NABIL_ALERT.exec(body.replace(/\s+/g, ' ').trim());
    if (!match) {
      return null;
    }
    const [, day, time, kind, amount, balance, rawRemarks] = match;
    const remarks = rawRemarks.replace(/[,\s]+$/, '');
    return {
      date: dateAt(day, time),
      account: 'Nabil',
      direction: kind === 'Credit' ? 'IN' : 'OUT',
      amount: amountFrom(amount),
      balance: amountFrom(balance),
      remarks,
      ...this.counterpartyOf(remarks)
    };
  }

  counterpartyOf(remarks) {
    const qrPayment = NABIL_QR_PAYMENT.exec(remarks);
    if (qrPayment) {
      return asPayment(qrPayment[1].trim());
    }
    const walletLoad = NABIL_ESEWA_LOAD.exec(remarks);
    if (walletLoad) {
      return this.owner.hasWallet(walletLoad[1]) ? asTransfer('Own eSewa wallet ' + walletLoad[1]) : asPayment('eSewa ' + walletLoad[1]);
    }
    const fixedDeposit = NABIL_FIXED_DEPOSIT.exec(remarks);
    if (fixedDeposit) {
      return asTransfer('Fixed deposit ' + (fixedDeposit[1] || fixedDeposit[2]));
    }
    const named = namedCounterparty(remarks, NABIL_COUNTERPARTIES);
    if (named) {
      return this.owner.isIn(named) ? asTransfer(named) : asPayment(named);
    }
    return asPayment(remarks.slice(0, UNKNOWN_COUNTERPARTY_LENGTH));
  }
}

function dateAt(day, time) {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}
