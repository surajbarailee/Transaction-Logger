/** Nabil Bank extractor. Pure - no Gmail, no Sheet. Returns a row object or null. */

const NABIL_FROM = 'from:txn-alert@nabilbank.com in:anywhere';
const NABIL_SEARCH = NABIL_FROM + ' newer_than:7d';

// Fields in order: date, time, Debit/Credit, amount, balance, remarks.
// Remarks have no closing delimiter; the boilerplate footer terminates them, end-of-string is the fallback.
const NABIL_TXN = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (Debit|Credit) ([\d,]+\.\d{2}) ([\d,]+\.\d{2}) (.*?)(?:\s*Enjoy advanced|$)/;

function parseNabil(body) {
  const m = NABIL_TXN.exec(String(body).replace(/\s+/g, ' ').trim());
  if (!m) return null;

  const [, ymd, hm, kind, amount, balance, rawRemarks] = m;
  const [y, mo, d] = ymd.split('-').map(Number);
  const [hh, mi] = hm.split(':').map(Number);
  const remarks = rawRemarks.replace(/[,\s]+$/, '');

  return Object.assign({
    account: 'Nabil',
    date: new Date(y, mo - 1, d, hh, mi),
    // Credit is unverified against a real email; layout assumed identical to Debit.
    direction: kind === 'Credit' ? 'IN' : 'OUT',
    amount: Number(amount.replace(/,/g, '')),
    balance: Number(balance.replace(/,/g, '')),
    raw: remarks
  }, nabilRemark(remarks));
}

function nabilRemark(remarks) {
  // MPAY FPQR,<ref>,<MERCHANT>[,<my own note>] - stop at the comma, the note is not part of the merchant.
  const qr = /^MPAY FPQR,[^,]*,([^,]+)/.exec(remarks);
  if (qr) return { counterparty: qr[1].trim(), type: 'PAYMENT' };

  const esewa = /^eSewa Load (\d{10})/.exec(remarks);
  if (esewa) {
    const phone = esewa[1];
    return MY_WALLETS.indexOf(phone) >= 0
      ? { counterparty: 'eSewa wallet (own) ' + phone, type: 'TRANSFER' }
      : { counterparty: 'eSewa ' + phone, type: 'PAYMENT' };
  }

  return { counterparty: remarks.slice(0, 60), type: 'PAYMENT' };
}

function testNabil() {
  const email = r => 'Transaction Date Transaction Type Transaction Amount Available Balance Remarks   2026-08-23 14:13 Debit ' + r + '  Enjoy advanced account and payment features of nBank';
  const cases = [
    ['QR merchant', email('6,720.00 45,995.00 MPAY FPQR,000000001Us4,SAMPLE  STORE PVT LTD,'), 'SAMPLE STORE PVT LTD', 'PAYMENT', 6720, 'OUT'],
    ['QR with note', email('250.00 45,745.00 MPAY FPQR,112233Ab,SAMPLE PHARMACY,mouthwash'), 'SAMPLE PHARMACY', 'PAYMENT', 250, 'OUT'],
    ['eSewa other', email('100.00 45,715.00 eSewa Load 9800000003, 000000002'), 'eSewa 9800000003', 'PAYMENT', 100, 'OUT'],
    ['eSewa own', email('500.00 45,215.00 eSewa Load 9800000001, 000000003'), 'eSewa wallet (own) 9800000001', 'TRANSFER', 500, 'OUT'],
    ['unrecognised', email('110.00 45,715.00 MPAY  NIBLNPKT;00000000000001,00000000000009,trans'), 'MPAY NIBLNPKT;00000000000001,00000000000009,trans'.slice(0, 60), 'PAYMENT', 110, 'OUT'],
    ['credit', 'Transaction Date Transaction Type Transaction Amount Available Balance Remarks   2026-08-24 09:05 Credit 12,000.00 45,715.00 Salary NABIL', 'Salary NABIL', 'PAYMENT', 12000, 'IN']
  ];

  let failed = 0;
  cases.forEach(([name, body, counterparty, type, amount, direction]) => {
    const t = parseNabil(body);
    if (!t) { failed++; Logger.log('nabil ' + name + ': parse returned null'); return; }
    const bad = [];
    if (t.account !== 'Nabil') bad.push('account=' + t.account);
    if (t.counterparty !== counterparty) bad.push('counterparty=' + t.counterparty);
    if (t.type !== type) bad.push('type=' + t.type);
    if (t.amount !== amount) bad.push('amount=' + t.amount);
    if (t.direction !== direction) bad.push('direction=' + t.direction);
    if (bad.length) { failed++; Logger.log('nabil ' + name + ': ' + bad.join(', ')); }
  });
  Logger.log('nabil ' + (cases.length - failed) + '/' + cases.length + ' passed');
  return failed;
}
