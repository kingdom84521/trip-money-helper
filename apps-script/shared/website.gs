// ===== 分帳網站 =====
// 網站（https://github.com/kingdom84521/trip-money-helper）把消費和還錢送到這裡，由這裡檢查內容、呼叫「帳本」寫進試算表。
// 這個檔案不知道帳怎麼存。怎麼存由「ledger.gs」決定，它要提供這些函式：
//   ledgerSetUp_()              第一次設定
//   ledgerRefresh_()            網站讀取之前先做的事，例如補上缺的匯率
//   ledgerMembers_()            所有人的名字，順序固定。空著的位置回傳空字串
//   ledgerOptions_()            { types, methods, currencies }
//   ledgerRates_()              { rates, rateNames }
//   ledgerRate_(x)              這筆消費會用的匯率，查不到就回傳 0
//   ledgerDebts_()              [{ from, to, amounts }]
//   ledgerAddExpense_(x)        寫一筆消費，回傳它在第幾列。x.payer 是「大家認領」時，x.paid 是記帳的人自己先付的部分（可能沒有）
//                               x.extra 是說好要多出的人各多出多少，例如 { 小明: { amount: 3000, currency: '日圓' } }
//                               x.flag 代表還有人要多出，等他自己認領。x.stop 是在行程的哪一站花的，可能是空的
//   ledgerRemoveExpense_(x)     刪掉內容一樣的最後一筆消費
//   ledgerExpenses_()           每一筆消費：[{ row, date, item, type, amount, currency, pay, rate, payer, share, extra, flag, stop, payments }]
//                               payments 是 [{ row, date, name, amount, currency, pay }]，rate 是這筆消費的匯率，查不到就是 0
//   ledgerOrders_(all)          從上面那些挑出開放訂單，以及有人多出錢的消費。沒有給 all 就自己讀
//   ledgerRemoveOrder_(o)       刪掉一筆訂單和它的付款
//   ledgerAddPayment_(o, p)     記某個人幫這筆訂單付了多少
//   ledgerRemovePayment_(o, p)  刪掉一筆付款
//   ledgerSetExtra_(o, name, extra, flag)   改某個人多出多少（extra 是 null 就清掉），並改掉「有人要多出」。name 是空的就只改標記
//   ledgerSetStop_(o, stop)     改這筆消費是在哪一站花的
//   ledgerRepayments_()         每一筆還錢：[{ date, from, to, amount, currency, method, items }]。items 用 readItems_ 從存起來的文字讀回來
//   ledgerAddRepayment_(x)      寫一筆還錢。x.settles 有值，代表剛好把那筆欠款還清。x.items 是結哪幾筆，用 itemsText_ 變成文字存起來。
//                               x.rate 有值就用這個匯率
//   ledgerRemoveRepayment_(x)   刪掉內容一樣的最後一筆還錢
//   ledgerPlan_()               每天的行程：[{ date, steps }]，經過的每一個點都要有，包含車站。不提供行程就回傳 []
//                               steps 是 [{ time: '09:03', label, name, kind }]。label 是畫面上的名稱，name 是時刻表用的名稱，
//                               kind 是 stop（景點、吃飯）、home（飯店）或 via（車站和上下車的地方）。
//                               知道的話再加上 stay 待幾小時、end 待到最後、rest 可以縮短、way 怎麼去下一個、min 要幾分鐘、to 是搭車到哪一站、
//                               note 備註、rain 雨天備案、map 地圖的網址、info 查班次的網址
//   ledgerRides_()              時刻表：[{ date, from, to, line, type, min, times }]，沒有就回傳 []
// 改完程式要重新部署一個版本，網站才會用到新的程式。

const SITE = 'https://kingdom84521.github.io/trip-money-helper/';
const SITE_KEY = 'website_key'; // 通行碼。沒有通行碼的人看不到也不能記
const PAYS = ['現金', '刷卡'];
const ASKED = 'asked_'; // 誰記了「有人要多出」的消費，只有他可以改成沒有人要多出
const EVERYONE = '大家認領'; // 「誰先付」是這個的時候，付了多少由每個人自己認領

// 第一次使用時執行：會要求授權、準備試算表，並產生通行碼
function setUpWebsite() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(SITE_KEY)) props.setProperty(SITE_KEY, Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  setUpPush_();
  UrlFetchApp.getRequest(SITE); // 讓 Google 一起要求對外連線的權限，送通知和查匯率會用到
  ledgerSetUp_();
  console.log('網站可以用了。給大家的網址（把「部署作業ID」換成「部署 > 管理部署作業」裡的那一串）：');
  console.log(siteUrl_('部署作業ID'));
}

function siteUrl_(id) {
  return SITE + '?s=' + id + '&k=' + PropertiesService.getScriptProperties().getProperty(SITE_KEY);
}

// 網站用 POST 送 { key, name, args } 過來，只有列在這裡的函式可以呼叫
function doPost(e) {
  const allowed = { webLoad, webSaveExpense, webSaveRepayment, webUndoExpense, webUndoRepayment, webSavePhone, webRemovePhone, webTestPush,
    webClaimPayment, webUndoPayment, webClaimExtra, webUndoExtra, webDropExtra, webRemoveOrder, webSetStop };
  let result;
  try {
    const request = JSON.parse(e.postData.contents);
    if (!Object.keys(allowed).includes(request.name)) throw new Error('網站的版本太舊了，請重新整理。');
    result = { value: allowed[request.name](request.key, ...(request.args || [])) };
  } catch (err) {
    console.error(err);
    result = { error: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:18px/1.7 sans-serif;padding:24px">這不是給人打開的網址，請用別人傳給你的分帳網站網址。</p>')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ----- 網站會呼叫的函式 -----

function webLoad(key) {
  checkKey_(key);
  withLock_(ledgerRefresh_);
  return Object.assign(webState_(), { rides: ledgerRides_() }); // 時刻表不會變，只在讀取時送
}

function webSaveExpense(key, id, data) {
  return webWrite_(key, id, () => {
    const names = ledgerMembers_().filter(Boolean);
    const options = ledgerOptions_();
    const x = cleanExpense_(data);
    if (!x.item) throw new Error('請填買了什麼。');
    pick_(x.type, options.types);
    pick_(x.currency, options.currencies.map(c => c.name));
    pick_(x.pay, PAYS);
    if (x.payer && !data.open) pick_(x.payer, names);
    x.share = names.filter(n => (data.share || []).includes(n));
    if (!x.share.length) throw new Error('請選誰要一起分。');
    if (Object.keys(x.extra).some(n => !x.share.includes(n))) throw new Error('多出錢的人也要在一起分的名單裡。');
    // 每個人多出的錢可以用不同的幣別，先都換成跟「金額」一樣的
    const money = options.currencies.map(c => c.name);
    Object.values(x.extra).forEach(e => pick_(e.currency, money));
    const rate = Object.values(x.extra).some(e => e.currency !== x.currency) ? ledgerRate_(x) : 1;
    if (!rate) throw new Error('現在查不到匯率，多出的錢請先用跟金額一樣的幣別記。');
    const more = Object.fromEntries(Object.entries(x.extra).map(([n, e]) => [n, e.currency === x.currency ? e.amount : e.currency === money[0] ? e.amount * rate : e.amount / rate]));
    const each = (x.amount - Object.values(more).reduce((a, b) => a + b, 0)) / x.share.length;
    if (each < 0) throw new Error('多出的錢加起來超過總金額了。');
    if (data.open) openOrder_(x, data, names, money);
    const row = ledgerAddExpense_(x);
    if (x.flag) PropertiesService.getScriptProperties().setProperty(askedKey_(x), cleanText_(data.by, 40));
    return { each: each, more: more, row: row, open: x.payer === EVERYONE || x.flag }; // each 是沒有多出的人要分擔多少，more 是多出的人再加多少
  });
}

// 記帳的人只付了一部分，或還沒付：剩下的等大家認領
function openOrder_(x, data, names, money) {
  const by = pick_(cleanText_(data.by, 40), names);
  const rate = ledgerRate_(x);
  const order = { amount: x.amount, currency: x.currency, rate: rate, payer: EVERYONE, payments: [] };
  if (data.paid) {
    x.paid = { name: by, amount: cleanAmount_(data.paid.amount), currency: pick_(cleanText_(data.paid.currency, 20), money), pay: x.pay, date: x.date };
    order.payments.push(x.paid);
  }
  const left = left_(order);
  if (left < -tiny_(order)) throw new Error('你付的錢超過總金額了。');
  if (left <= tiny_(order)) { x.payer = by; delete x.paid; return; }
  if (ledgerOrders_().some(o => o.payer === EVERYONE && o.item === x.item)) throw new Error('已經有一筆「' + x.item + '」了，請換一個名稱。');
  x.payer = EVERYONE;
}

function webClaimPayment(key, id, ref, data) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    const p = {
      name: pick_(cleanText_(data.name, 40), ledgerMembers_().filter(Boolean)), amount: cleanAmount_(data.amount),
      currency: pick_(cleanText_(data.currency, 20), ledgerOptions_().currencies.map(c => c.name)),
      pay: pick_(cleanText_(data.pay, 20), PAYS), date: cleanDate_(data.date)
    };
    const left = left_(o);
    if (o.payer !== EVERYONE || left <= tiny_(o)) throw new Error('這筆已經付完了。');
    if (inOrder_(o, p) > left + tiny_(o)) throw new Error('超過還差的金額了，請重新整理看看還差多少。');
    ledgerAddPayment_(o, p);
    return {};
  });
}

function webUndoPayment(key, id, ref, data) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    const same = p => p.name === data.name && p.date === data.date && p.currency === data.currency && Math.abs(p.amount - data.amount) < 0.001;
    const p = o.payments.find(v => v.row === data.row && same(v)) || o.payments.find(same);
    if (!p) throw new Error('找不到這筆付款，可能已經有人改過了。');
    ledgerRemovePayment_(o, p);
    return {};
  });
}

function webClaimExtra(key, id, ref, data) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    if (!o.flag) throw new Error('這筆已經沒有人要多出了。');
    const name = cleanText_(data.name, 40);
    if (!o.share.includes(name)) throw new Error('多出錢的人也要在一起分的名單裡。');
    const e = { amount: cleanAmount_(data.amount), currency: pick_(cleanText_(data.currency, 20), ledgerOptions_().currencies.map(c => c.name)) };
    const all = Object.values(Object.assign({}, o.extra, { [name]: e })).reduce((sum, v) => sum + inOrder_(o, v), 0);
    if (all > o.amount) throw new Error('多出的錢加起來超過總金額了。');
    ledgerSetExtra_(o, name, e, data.more === true);
    if (data.more !== true) forgetAsked_(o);
    return {};
  });
}

function webUndoExtra(key, id, ref, name) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    if (!o.extra[name]) throw new Error('找不到這筆，可能已經有人改過了。');
    ledgerSetExtra_(o, name, null, true);
    return {};
  });
}

function webDropExtra(key, id, ref, by) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref), asked = askedBy_(o);
    if (asked && asked !== by) throw new Error('只有' + asked + '可以改，這筆是他記的。');
    ledgerSetExtra_(o, '', null, false);
    forgetAsked_(o);
    return {};
  });
}

function askedKey_(o) {
  return ASKED + [cleanDay_(o.date), o.item, o.amount].join('|');
}

// 找不到是誰記的（例如自己在試算表填的），就看是誰付的。好幾個人付的就回傳空字串，誰都可以改
function askedBy_(o) {
  const names = ledgerMembers_(), by = PropertiesService.getScriptProperties().getProperty(askedKey_(o));
  return names.includes(by) ? by : names.includes(o.payer) ? o.payer : '';
}

function forgetAsked_(o) {
  PropertiesService.getScriptProperties().deleteProperty(askedKey_(o));
}

// 拿回來改：別人已經認領過就不能刪
function webRemoveOrder(key, id, ref, by) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    if (o.payments.map(p => p.name).concat(Object.keys(o.extra)).some(n => n !== by)) throw new Error('已經有別人認領了，不能刪掉。');
    ledgerRemoveOrder_(o);
    forgetAsked_(o);
    return {};
  });
}

// 改在哪一站花的。只有付錢的人可以改，當場各付各的就是一起分的人
function webSetStop(key, id, ref, stop, by) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref, ledgerExpenses_());
    const who = o.payer === EVERYONE ? o.payments.map(p => p.name) : ledgerMembers_().includes(o.payer) ? [o.payer] : o.share;
    if (!who.includes(by)) throw new Error('只有付錢的人可以改。');
    ledgerSetStop_(o, cleanText_(stop, 80));
    return {};
  });
}

function webSaveRepayment(key, id, data) {
  return webWrite_(key, id, () => {
    const names = ledgerMembers_().filter(Boolean);
    const currencies = ledgerOptions_().currencies;
    const x = cleanRepayment_(data);
    pick_(x.from, names);
    pick_(x.to, names);
    if (x.from === x.to) throw new Error('給錢和收錢的人不能是同一個人。');
    if (data.by !== x.from) throw new Error('只能記自己給的錢。');
    if (!x.method) throw new Error('請填怎麼給的。');
    const currency = currencies[currencies.findIndex(c => c.name === pick_(x.currency, currencies.map(c => c.name)))];
    // 剛好還清時，用欠款原本的數字，才不會剩下零頭
    const debt = ledgerDebts_().find(d => d.from === x.from && d.to === x.to);
    if (debt && Math.abs(debt.amounts[x.currency] - x.amount) <= 0.5 / 10 ** currency.digits) {
      x.amount = debt.amounts[x.currency];
      x.settles = debt;
    }
    const done = settleItems_(x, data.items || []);
    ledgerAddRepayment_(x);
    x.done = done;
    return { amount: x.amount, done: done, notice: notifyPayee_(x, data.by) };
  });
}

function webUndoExpense(key, id, data) {
  return webWrite_(key, id, () => {
    ledgerRemoveExpense_(cleanExpense_(data));
    return {};
  });
}

function webUndoRepayment(key, id, data) {
  return webWrite_(key, id, () => {
    const x = cleanRepayment_(data);
    if (data.by !== x.from) throw new Error('只有給錢的人可以取消。');
    x.items = (data.items || []).map(v => ({ date: cleanDay_(v.date), item: cleanText_(v.item, 40), amount: Number(v.amount), currency: cleanText_(v.currency, 20) }));
    ledgerRemoveRepayment_(x);
    return {};
  });
}

// ----- 每一筆消費還欠多少 -----

// 一筆消費裡誰要給誰多少，用那筆消費的幣別。好幾個人先付的，照每個人多付的比例給
function owes_(o, names) {
  if (!(o.rate > 0) || !o.share.length || (o.payer !== EVERYONE && !names.includes(o.payer))) return [];
  const net = {}, add = (n, v) => { net[n] = (net[n] || 0) + v; };
  const more = Object.entries(o.extra).map(([n, e]) => [n, inOrder_(o, e)]);
  const each = (o.amount - more.reduce((sum, [, v]) => sum + v, 0)) / o.share.length;
  o.share.forEach(n => add(n, -each));
  more.forEach(([n, v]) => add(n, -v));
  if (o.payer === EVERYONE) o.payments.forEach(p => add(p.name, inOrder_(o, p))); else add(o.payer, o.amount);
  const small = tiny_(o), take = Object.keys(net).filter(n => net[n] > small), all = take.reduce((sum, n) => sum + net[n], 0);
  return Object.keys(net).filter(n => net[n] < -small).flatMap(n => take.map(t => ({ from: n, to: t, amount: -net[n] * net[t] / all })));
}

// 每一筆消費還有誰沒結清。有寫「結哪幾筆」的還錢先扣那幾筆；
// 剩下的（沒有寫哪一筆的還錢、互相抵掉的）從最舊的開始扣，所以加起來不會超過他真正欠的錢
function owing_(all, isOpen) {
  const names = ledgerMembers_().filter(Boolean), currencies = ledgerOptions_().currencies, home = currencies[currencies.length - 1];
  const lines = all.filter(o => o.date && !isOpen(o)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row)
    .flatMap(o => owes_(o, names).map(x => ({ row: o.row, item: o.item, date: o.date, currency: o.currency, rate: o.rate, from: x.from, to: x.to, due: x.amount, left: x.amount, small: tiny_(o) })));
  ledgerRepayments_().forEach(r => r.items.forEach(v => {
    let money = v.amount;
    lines.filter(l => l.from === r.from && l.to === r.to && l.item === v.item && l.date === v.date).forEach(l => {
      const n = Math.min(money, l.left);
      l.left -= n;
      money -= n;
    });
  }));
  const debts = ledgerDebts_(), value = l => l.currency === home.name ? l.left : l.left * l.rate;
  names.forEach(n => {
    const mine = lines.filter(l => l.from === n);
    let over = mine.reduce((sum, l) => sum + value(l), 0) - debts.filter(d => d.from === n).reduce((sum, d) => sum + d.amounts[home.name], 0);
    mine.filter(l => l.left > 0).forEach(l => {
      const v = value(l), part = Math.min(over, v);
      if (part <= 0) return;
      l.left *= 1 - part / v;
      over -= part;
    });
  });
  return lines.map(({ small, ...l }) => Object.assign(l, { left: l.left > small ? l.left : 0 }));
}

// 把這次給的錢照順序放進選的那幾筆，回傳剛好結清的項目名稱。給得不夠時，最後一筆會留著還差的錢；給得比較多，多的從總欠款扣
function settleItems_(x, refs) {
  x.items = [];
  if (!refs.length) return [];
  const currencies = ledgerOptions_().currencies, home = currencies[currencies.length - 1];
  const lines = owingNow_().filter(l => l.from === x.from && l.to === x.to && l.left > 0);
  const picked = refs.map(ref => {
    const same = l => l.item === ref.item && l.date === ref.date, l = lines.find(v => v.row === ref.row && same(v)) || lines.find(same);
    if (!l) throw new Error('「' + ref.item + '」已經結清或改過了，請重新整理。');
    return l;
  });
  const there = l => l.currency === home.name ? l.left / l.rate : l.left, here = l => l.currency === home.name ? l.left : l.left * l.rate;
  const need = l => x.currency === home.name ? here(l) : there(l);
  const total = picked.reduce((sum, l) => sum + need(l), 0), small = 0.5 / 10 ** currencies.find(c => c.name === x.currency).digits;
  if (!x.settles && Math.abs(total - x.amount) <= small * 1.01) x.amount = total; // 畫面上的數字是四捨五入的
  let rest = x.amount, value = 0;
  const done = [];
  picked.forEach(l => {
    const n = need(l), part = rest >= n - small ? 1 : Math.max(0, rest) / n;
    if (part <= 0) return;
    rest = Math.max(0, rest - n * part);
    value += (x.currency === home.name ? there(l) : here(l)) * part;
    x.items.push({ date: l.date, item: l.item, amount: Math.round(l.left * part * 100) / 100, currency: l.currency });
    if (part === 1) done.push(l.item);
  });
  if (currencies.length > 1 && !x.settles) { // 每一筆用自己那天的匯率，合起來的匯率寫在這筆還錢上
    const now = rest > small ? ledgerRate_({ date: x.date, currency: currencies[0].name, pay: PAYS[0] }) : 0;
    if (rest <= small) x.rate = x.currency === home.name ? x.amount / value : value / x.amount;
    else if (now) x.rate = x.currency === home.name ? x.amount / (value + rest / now) : (value + rest * now) / x.amount;
  }
  return done;
}

// 結哪幾筆存成文字，一行一筆：「2027/2/21 拉麵晚餐 1,200 日圓」
function itemsText_(items) {
  return (items || []).map(v => v.date.split('-').map(Number).join('/') + ' ' + v.item + ' ' + Number(v.amount).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + v.currency).join('\n');
}

function readItems_(text) {
  return String(text).split('\n').map(line => /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (.+) ([\d,]+(?:\.\d+)?) (\S+)$/.exec(line.trim())).filter(Boolean)
    .map(m => ({ date: m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'), item: m[4], amount: Number(m[5].replace(/,/g, '')), currency: m[6] }));
}

// ----- 共用 -----

function checkKey_(key) {
  const real = PropertiesService.getScriptProperties().getProperty(SITE_KEY);
  if (!real || String(key) !== real) throw new Error('這個網址不能用了，請跟傳給你的人要新的網址。');
}

function withLock_(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('現在有人也在記，請再按一次。');
  try {
    return work();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

// 一次只寫一筆。同一個 id 送兩次（網路斷掉重按）只會記一次
function webWrite_(key, id, work) {
  checkKey_(key);
  return withLock_(() => {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'done_' + String(id).slice(0, 60);
    const done = cache.get(cacheKey);
    const result = done ? JSON.parse(done) : work();
    if (!done) cache.put(cacheKey, JSON.stringify(result), 21600);
    SpreadsheetApp.flush();
    result.state = webState_();
    return result;
  });
}

// ----- 開放訂單 -----

function findOrder_(ref, list) {
  const all = list || ledgerOrders_(), same = o => o.item === ref.item && o.date === ref.date && Math.abs(o.amount - ref.amount) < 0.001;
  const o = all.find(v => v.row === ref.row && same(v)) || all.find(same);
  if (!o) throw new Error('找不到這筆，可能已經有人改過了，請重新整理。');
  return o;
}

// 換成跟訂單一樣的幣別
function inOrder_(o, money) {
  if (money.currency === o.currency) return money.amount;
  if (!(o.rate > 0)) throw new Error('現在查不到匯率，請先用跟總金額一樣的幣別。');
  return money.currency === ledgerOptions_().currencies[0].name ? money.amount * o.rate : money.amount / o.rate;
}

// 還差多少沒付，用訂單的幣別
function left_(o) {
  return o.payer === EVERYONE ? o.amount - o.payments.reduce((sum, p) => sum + inOrder_(o, p), 0) : 0;
}

// 換算幣別會有零頭，差不到這個數字就當作付完了
function tiny_(o) {
  const currencies = ledgerOptions_().currencies, home = currencies[currencies.length - 1];
  const n = 0.6 / 10 ** home.digits;
  return o.currency === home.name || !(o.rate > 0) ? n : n / o.rate;
}

function isOpen_(o) {
  return o.flag || left_(o) > tiny_(o);
}

// 每一列消費是不是還沒分攤。只有這裡面有的才是開放訂單
function openRows_(all) {
  return Object.fromEntries(ledgerOrders_(all).map(o => [o.row, isOpen_(o)]));
}

function owingNow_() {
  const all = ledgerExpenses_(), open = openRows_(all);
  return owing_(all, o => isWaiting_(o, open));
}

function isWaiting_(o, open) {
  return o.row in open ? open[o.row] : !o.payer || o.payer === EVERYONE || o.flag;
}

function webState_() {
  const all = ledgerExpenses_(), open = openRows_(all);
  const orders = ledgerOrders_(all).map(o => Object.assign({ left: Math.max(0, left_(o)), open: open[o.row], by: o.flag ? askedBy_(o) : '' }, o));
  const waiting = o => isWaiting_(o, open);
  return Object.assign({
    title: SpreadsheetApp.getActive().getName(),
    names: ledgerMembers_().filter(Boolean),
    debts: ledgerDebts_(),
    orders: orders,
    // 「我的花費」用這個知道自己付了多少、分擔多少。open 是 true 代表還沒分攤
    spends: all.filter(o => o.date && o.share.length).map(o => Object.assign({}, o, { open: waiting(o) })),
    owing: owing_(all, waiting),
    repays: ledgerRepayments_(),
    plan: ledgerPlan_(),
    pushKey: PropertiesService.getScriptProperties().getProperty(PUSH.PUBLIC) || ''
  }, ledgerOptions_(), ledgerRates_());
}

function cleanExpense_(data) {
  return {
    date: cleanDate_(data.date), item: cleanText_(data.item, 40), type: cleanText_(data.type, 20), amount: cleanAmount_(data.amount),
    currency: cleanText_(data.currency, 20), pay: cleanText_(data.pay, 20), payer: cleanText_(data.payer, 40),
    extra: cleanExtra_(data.extra), flag: data.flag === true, stop: cleanText_(data.stop, 80)
  };
}

function cleanExtra_(extra) {
  if (Object.values(Object(extra)).concat(extra || {}).some(v => typeof v !== 'object') || extra === 0) throw new Error('網站的版本太舊了，請重新整理。');
  return Object.fromEntries(Object.entries(extra || {}).map(([name, e]) => [cleanText_(name, 40), { amount: cleanAmount_(e.amount), currency: cleanText_(e.currency, 20) }]));
}

function cleanRepayment_(data) {
  return {
    date: cleanDate_(data.date), from: cleanText_(data.from, 40), to: cleanText_(data.to, 40), amount: cleanAmount_(data.amount),
    currency: cleanText_(data.currency, 20), method: cleanText_(data.method, 20)
  };
}

function cleanAmount_(value) {
  const n = Number(value);
  if (!(n > 0 && n < 100000000)) throw new Error('請填大於 0 的金額。');
  return n;
}

function cleanText_(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function pick_(value, list) {
  if (!list.includes(value)) throw new Error('有一個選項對不上試算表，請重新整理網頁再試一次。');
  return value;
}

// 網站送來的是 2027-02-21，這裡都用 2027/2/21
function cleanDate_(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!m) throw new Error('請選哪一天。');
  return m[1] + '/' + Number(m[2]) + '/' + Number(m[3]);
}

// 同一天的兩種寫法（2027-02-21、2027/2/21）都變成 2027-02-21
function cleanDay_(value) {
  return String(value).split(/[-/]/).map(n => n.padStart(2, '0')).join('-');
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

function sameDay_(value, day) {
  return isDate_(value) && Utilities.formatDate(value, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy/M/d') === day;
}
