const NABIL_ALERT = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (Debit|Credit) ([\d,]+\.\d{2}) ([\d,]+\.\d{2}) (.*?)(?:\s*Enjoy advanced|$)/;
const NABIL_QR_PAYMENT = /^MPAY FPQR,[^,]*,([^,]+)/;
const NABIL_ESEWA_LOAD = /^eSewa Load (\d{10})/;
const UNKNOWN_COUNTERPARTY_LENGTH = 60;

class NabilAlertParser {
  constructor(ownWallets) {
    this.ownWallets = ownWallets;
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
      return { counterparty: qrPayment[1].trim(), type: 'PAYMENT' };
    }
    const walletLoad = NABIL_ESEWA_LOAD.exec(remarks);
    if (walletLoad && this.ownWallets.includes(walletLoad[1])) {
      return { counterparty: 'Own eSewa wallet ' + walletLoad[1], type: 'TRANSFER' };
    }
    if (walletLoad) {
      return { counterparty: 'eSewa ' + walletLoad[1], type: 'PAYMENT' };
    }
    return { counterparty: remarks.slice(0, UNKNOWN_COUNTERPARTY_LENGTH), type: 'PAYMENT' };
  }
}

function dateAt(day, time) {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

function amountFrom(text) {
  return Number(text.replace(/,/g, ''));
}
