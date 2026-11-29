const ESEWA_DATE = String.raw`(\d{1,2}) ([A-Z][a-z]{2}) (\d{4}), (\d{1,2}):(\d{2}):(\d{2}) ([AP]M)`;
const ESEWA_AMOUNT = String.raw`([\d,]+(?:\.\d+)?)`;
const ESEWA_PAYMENT = new RegExp(String.raw`Thank you for the payment\b.*?Transaction Amount \(NPR\) (.+?) ${ESEWA_DATE} (\S+) ${ESEWA_AMOUNT}`);
const ESEWA_BANK_LOAD = new RegExp(String.raw`Your fund load from bank details is as follows:.*?Transaction Amount \(NPR\) (.+?) ${ESEWA_DATE} (\S+) ${ESEWA_AMOUNT}`);
const ESEWA_FUND_TRANSFER = new RegExp(String.raw`You have transferred \*?NPR\.? ${ESEWA_AMOUNT}\*? to (.+?) on ${ESEWA_DATE}\.? Transaction Id : \*?(\w+)`);
const ESEWA_BANK_WITHDRAWAL = new RegExp(String.raw`Account Name : (.+?) Account Number : (\d+) Transaction Amount \(NPR\) : ${ESEWA_AMOUNT}(?: View more <[^>]*/transaction/(\w+)/)?`);

class EsewaParser {
  constructor(owner) {
    this.owner = owner;
  }

  parse(body, receivedAt) {
    const text = body.replace(/\s+/g, ' ');
    return this.paymentIn(text) || this.bankLoadIn(text) || this.fundTransferIn(text) || this.bankWithdrawalIn(text, receivedAt);
  }

  paymentIn(text) {
    const match = ESEWA_PAYMENT.exec(text);
    return match && esewaTransaction(esewaDateOf(match.slice(2, 9)), 'OUT', match[10], asPayment(match[1].trim()), match[9]);
  }

  bankLoadIn(text) {
    const match = ESEWA_BANK_LOAD.exec(text);
    return match && esewaTransaction(esewaDateOf(match.slice(2, 9)), 'IN', match[10], asTransfer(match[1].trim()), match[9]);
  }

  fundTransferIn(text) {
    const match = ESEWA_FUND_TRANSFER.exec(text);
    if (!match) {
      return null;
    }
    const recipient = match[2].trim();
    const counterparty = this.owner.hasWallet(recipient) ? asTransfer('Own eSewa wallet ' + recipient)
      : this.owner.isIn(recipient) ? asTransfer(recipient) : asPayment(recipient);
    return esewaTransaction(esewaDateOf(match.slice(3, 10)), 'OUT', match[1], counterparty, match[10]);
  }

  bankWithdrawalIn(text, receivedAt) {
    const match = ESEWA_BANK_WITHDRAWAL.exec(text);
    if (!match) {
      return null;
    }
    const [, name, account, amount, code] = match;
    const recipient = `${name.trim()}, a/c ${account}`;
    const counterparty = this.owner.isIn(recipient) ? asTransfer(recipient) : asPayment(recipient);
    return esewaTransaction(receivedAt, 'OUT', amount, counterparty, code || '');
  }
}

function esewaTransaction(date, direction, amount, counterparty, remarks) {
  return { date, account: 'eSewa', direction, amount: amountFrom(amount), balance: '', remarks, ...counterparty };
}

function esewaDateOf([day, month, year, hours, minutes, seconds, meridiem]) {
  const hour24 = Number(hours) % 12 + (meridiem === 'PM' ? 12 : 0);
  return localDate(Number(year), month, Number(day), hour24, Number(minutes), Number(seconds));
}
