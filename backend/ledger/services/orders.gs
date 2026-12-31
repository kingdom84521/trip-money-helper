// 開放訂單：錢還沒付完，或是還有人要多出的消費。

function openOrder_(x, data, names, money) {
  const by = pick_(cleanText_(data.by, 40), names);
  const rate = ledgerRate_(x);
  const order = { amount: x.amount, currency: x.currency, rate: rate, payer: EVERYONE, payments: [] };
  if (data.paid) {
    x.paid = {
      name: by,
      amount: cleanAmount_(data.paid.amount),
      currency: pick_(cleanText_(data.paid.currency, 20), money),
      pay: x.pay,
      date: x.date
    };
    order.payments.push(x.paid);
  }
  const left = left_(order);
  if (left < -tiny_(order)) throw new Error('你付的錢超過總金額了。');
  if (left <= tiny_(order)) {
    x.payer = by;
    delete x.paid;
    return;
  }
  if (ledgerOrders_().some(o => o.payer === EVERYONE && o.item === x.item))
    throw new Error('已經有一筆「' + x.item + '」了，請換一個名稱。');
  x.payer = EVERYONE;
}

function findOrder_(ref, list) {
  const all = list || ledgerOrders_(),
    same = o => o.item === ref.item && o.date === ref.date && Math.abs(o.amount - ref.amount) < 0.001;
  const o = all.find(v => v.row === ref.row && same(v)) || all.find(same);
  if (!o) throw new Error('找不到這筆，可能已經有人改過了，請重新整理。');
  return o;
}

function inOrder_(o, money) {
  if (money.currency === o.currency) return money.amount;
  if (!(o.rate > 0)) throw new Error('現在查不到匯率，請先用跟總金額一樣的幣別。');
  return money.currency === ledgerOptions_().currencies[0].name ? money.amount * o.rate : money.amount / o.rate;
}

function left_(o) {
  return o.payer === EVERYONE ? o.amount - o.payments.reduce((sum, p) => sum + inOrder_(o, p), 0) : 0;
}

function tiny_(o) {
  const currencies = ledgerOptions_().currencies,
    home = currencies[currencies.length - 1];
  const n = 0.6 / 10 ** home.digits;
  return o.currency === home.name || !(o.rate > 0) ? n : n / o.rate;
}

function isOpen_(o) {
  return o.flag || left_(o) > tiny_(o);
}

function openRows_(all) {
  return Object.fromEntries(ledgerOrders_(all).map(o => [o.row, isOpen_(o)]));
}

function isWaiting_(o, open) {
  return o.row in open ? open[o.row] : !o.payer || o.payer === EVERYONE || o.flag;
}

function askedKey_(o) {
  return ASKED + [cleanDay_(o.date), o.item, o.amount].join('|');
}

function askedBy_(o) {
  const names = ledgerMembers_(),
    by = currentNames_()(PropertiesService.getScriptProperties().getProperty(askedKey_(o)));
  return names.includes(by) ? by : names.includes(o.payer) ? o.payer : '';
}

function forgetAsked_(o) {
  PropertiesService.getScriptProperties().deleteProperty(askedKey_(o));
}
