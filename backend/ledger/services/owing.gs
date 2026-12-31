// 每一筆消費誰還欠誰多少，以及還錢的時候結掉哪幾筆。

function owes_(o, names) {
  if (!(o.rate > 0) || !o.share.length || (o.payer !== EVERYONE && !names.includes(o.payer))) return [];
  const net = {},
    add = (n, v) => {
      net[n] = (net[n] || 0) + v;
    };
  const more = Object.entries(o.extra).map(([n, e]) => [n, inOrder_(o, e)]);
  const each = (o.amount - more.reduce((sum, [, v]) => sum + v, 0)) / o.share.length;
  o.share.forEach(n => add(n, -each));
  more.forEach(([n, v]) => add(n, -v));
  if (o.payer === EVERYONE) o.payments.forEach(p => add(p.name, inOrder_(o, p)));
  else add(o.payer, o.amount);
  const small = tiny_(o),
    take = Object.keys(net).filter(n => net[n] > small),
    all = take.reduce((sum, n) => sum + net[n], 0);
  return Object.keys(net)
    .filter(n => net[n] < -small)
    .flatMap(n => take.map(t => ({ from: n, to: t, amount: (-net[n] * net[t]) / all })));
}

function owing_(all, isOpen) {
  const names = ledgerMembers_().filter(Boolean),
    currencies = ledgerOptions_().currencies,
    home = currencies[currencies.length - 1];
  const lines = all
    .filter(o => o.date && !isOpen(o))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row))
    .flatMap(o =>
      owes_(o, names).map(x => ({
        row: o.row,
        item: o.item,
        date: o.date,
        currency: o.currency,
        rate: o.rate,
        from: x.from,
        to: x.to,
        due: x.amount,
        left: x.amount,
        small: tiny_(o)
      }))
    );
  ledgerRepayments_().forEach(r =>
    r.items.forEach(v => {
      let money = v.amount;
      lines
        .filter(l => l.from === r.from && l.to === r.to && l.item === v.item && l.date === v.date)
        .forEach(l => {
          const n = Math.min(money, l.left);
          l.left -= n;
          money -= n;
        });
    })
  );
  const debts = ledgerDebts_(),
    value = l => (l.currency === home.name ? l.left : l.left * l.rate);
  names.forEach(n => {
    const mine = lines.filter(l => l.from === n);
    let over =
      mine.reduce((sum, l) => sum + value(l), 0) -
      debts.filter(d => d.from === n).reduce((sum, d) => sum + d.amounts[home.name], 0);
    mine
      .filter(l => l.left > 0)
      .forEach(l => {
        const v = value(l),
          part = Math.min(over, v);
        if (part <= 0) return;
        l.left *= 1 - part / v;
        over -= part;
      });
  });
  return lines.map(({ small, ...l }) => Object.assign(l, { left: l.left > small ? l.left : 0 }));
}

function owingNow_() {
  const all = ledgerExpenses_(),
    open = openRows_(all);
  return owing_(all, o => isWaiting_(o, open));
}

function settleItems_(x, refs) {
  x.items = [];
  if (!refs.length) return [];
  const currencies = ledgerOptions_().currencies,
    home = currencies[currencies.length - 1];
  const lines = owingNow_().filter(l => l.from === x.from && l.to === x.to && l.left > 0);
  const picked = refs.map(ref => {
    const same = l => l.item === ref.item && l.date === ref.date,
      l = lines.find(v => v.row === ref.row && same(v)) || lines.find(same);
    if (!l) throw new Error('「' + ref.item + '」已經結清或改過了，請重新整理。');
    return l;
  });
  const there = l => (l.currency === home.name ? l.left / l.rate : l.left),
    here = l => (l.currency === home.name ? l.left : l.left * l.rate);
  const need = l => (x.currency === home.name ? here(l) : there(l));
  const total = picked.reduce((sum, l) => sum + need(l), 0),
    small = 0.5 / 10 ** currencies.find(c => c.name === x.currency).digits;
  if (!x.settles && Math.abs(total - x.amount) <= small * 1.01) x.amount = total; // 畫面上的數字是四捨五入的
  let rest = x.amount,
    value = 0;
  const done = [];
  picked.forEach(l => {
    const n = need(l),
      part = rest >= n - small ? 1 : Math.max(0, rest) / n;
    if (part <= 0) return;
    rest = Math.max(0, rest - n * part);
    value += (x.currency === home.name ? there(l) : here(l)) * part;
    x.items.push({ date: l.date, item: l.item, amount: Math.round(l.left * part * 100) / 100, currency: l.currency });
    if (part === 1) done.push(l.item);
  });
  if (currencies.length > 1 && !x.settles) {
    // 每一筆用自己那天的匯率，合起來的匯率寫在這筆還錢上
    const now = rest > small ? ledgerRate_({ date: x.date, currency: currencies[0].name, pay: PAYS[0] }) : 0;
    if (rest <= small) x.rate = x.currency === home.name ? x.amount / value : value / x.amount;
    else if (now) x.rate = x.currency === home.name ? x.amount / (value + rest / now) : (value + rest * now) / x.amount;
  }
  return done;
}

function itemsText_(items) {
  return (items || [])
    .map(
      v =>
        v.date.split('-').map(Number).join('/') +
        ' ' +
        v.item +
        ' ' +
        Number(v.amount).toLocaleString('en-US', { maximumFractionDigits: 2 }) +
        ' ' +
        v.currency
    )
    .join('\n');
}

function readItems_(text) {
  return String(text)
    .split('\n')
    .map(line => /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (.+) ([\d,]+(?:\.\d+)?) (\S+)$/.exec(line.trim()))
    .filter(Boolean)
    .map(m => ({
      date: m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'),
      item: m[4],
      amount: Number(m[5].replace(/,/g, '')),
      currency: m[6]
    }));
}
