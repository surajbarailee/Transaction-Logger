const ESEWA_PAYMENT = /Thank you for the payment\b.*?Transaction Amount \(NPR\) (.+?) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}), (\d{1,2}):(\d{2}):(\d{2}) ([AP]M) (\S+) ([\d,]+(?:\.\d+)?)/;
const ESEWA_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

class EsewaParser {
  parse(body) {
    const match = ESEWA_PAYMENT.exec(body.replace(/\s+/g, ' '));
    if (!match) {
      return null;
    }
    const [, merchant, day, month, year, hours, minutes, seconds, meridiem, code, amount] = match;
    return {
      date: this.dateOf(year, month, day, hours, minutes, seconds, meridiem),
      account: 'eSewa',
      counterparty: merchant.trim(),
      direction: 'OUT',
      amount: amountFrom(amount),
      type: 'PAYMENT',
      balance: '',
      remarks: code
    };
  }

  dateOf(year, month, day, hours, minutes, seconds, meridiem) {
    const hour24 = Number(hours) % 12 + (meridiem === 'PM' ? 12 : 0);
    return new Date(Number(year), ESEWA_MONTHS.indexOf(month), Number(day), hour24, Number(minutes), Number(seconds));
  }
}
