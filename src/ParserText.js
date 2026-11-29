const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BANK_NAMES = new Map([
  ['NARBNPKA', 'Nabil Bank'],
  ['NIBLNPKT', 'NIMB'],
  ['GLBBNPKA', 'Global IME Bank'],
  ['LXBLNPKA', 'Laxmi Sunrise Bank'],
  ['PCBLNPKA', 'Prime Bank']
]);
const UNKNOWN_COUNTERPARTY_LENGTH = 60;

function amountFrom(text) {
  return Number(text.replace(/,/g, ''));
}

function localDate(year, monthAbbreviation, day, hours, minutes, seconds) {
  const month = MONTH_ABBREVIATIONS.indexOf(monthAbbreviation);
  return month < 0 ? new Date(NaN) : new Date(year, month, day, hours, minutes, seconds);
}

function bankNameOf(code) {
  return BANK_NAMES.get(code) || code;
}

function asPayment(counterparty) {
  return { counterparty, type: 'PAYMENT' };
}

function asTransfer(counterparty) {
  return { counterparty, type: 'TRANSFER' };
}

function namedCounterparty(text, rules) {
  for (const [pattern, nameOf] of rules) {
    const match = pattern.exec(text);
    if (match) {
      return nameOf(match).trim();
    }
  }
  return null;
}
