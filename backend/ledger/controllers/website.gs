// 網站（https://github.com/kingdom84521/trip-money-helper）會呼叫的 API。這裡只檢查送來的內容，再交給 services 和帳本。
// 帳怎麼存由 repositories 裡的帳本決定，見 repositories/README.md。
// 改完程式要重新部署一個版本，網站才會用到新的程式。
const SITE = 'https://kingdom84521.github.io/trip-money-helper/';
const SITE_KEY = 'website_key'; // 通行碼。沒有通行碼的人看不到也不能記
const PAYS = ['現金', '刷卡'];
const ASKED = 'asked_'; // 誰記了「有人要多出」的消費，只有他可以改成沒有人要多出
const NOBODY = '當場結清'; // 「誰先付」是這個的時候，每個人各付各的
const EVERYONE = '大家認領'; // 「誰先付」是這個的時候，付了多少由每個人自己認領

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

function doPost(e) {
  const allowed = {
    webLoad,
    webSaveExpense,
    webSaveRepayment,
    webUndoExpense,
    webUndoRepayment,
    webSavePhone,
    webRemovePhone,
    webTestPush,
    webClaimPayment,
    webUndoPayment,
    webClaimExtra,
    webUndoExtra,
    webDropExtra,
    webRemoveOrder,
    webSetStop,
    webJoin,
    webRename
  };
  let result;
  try {
    const request = JSON.parse(e.postData.contents);
    if (!Object.keys(allowed).includes(request.name)) throw new Error('網站的版本太舊了，請重新整理。');
    result = { value: allowed[request.name](request.key, ...withCurrentNames_(request.name, request.args || [])) };
  } catch (err) {
    console.error(err);
    result = { error: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return HtmlService.createHtmlOutput(
    '<p style="font:18px/1.7 sans-serif;padding:24px">這不是給人打開的網址，請用別人傳給你的分帳網站網址。</p>'
  ).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function webLoad(key) {
  checkKey_(key);
  withLock_(() => {
    ledgerRefresh_();
    settlePeople_();
  });
  const state = webState_();
  return Object.assign(state, withPlaces_(state.plan), { rides: ledgerRides_() }); // 時刻表和地點的位置不會變，只在讀取時送
}

function webSaveExpense(key, id, data) {
  return webWrite_(key, id, () => {
    const names = ledgerMembers_().filter(Boolean);
    const options = ledgerOptions_();
    const x = cleanExpense_(data);
    if (!x.item) throw new Error('請填買了什麼。');
    pick_(x.type, options.types);
    pick_(
      x.currency,
      options.currencies.map(c => c.name)
    );
    pick_(x.pay, PAYS);
    if (x.payer && !data.open) pick_(x.payer, names);
    (data.share || []).forEach(n => pick_(n, names));
    x.share = names.filter(n => (data.share || []).includes(n));
    if (!x.share.length) throw new Error('請選誰要一起分。');
    if (Object.keys(x.extra).some(n => !x.share.includes(n))) throw new Error('多出錢的人也要在一起分的名單裡。');
    // 每個人多出的錢可以用不同的幣別，先都換成跟「金額」一樣的
    const money = options.currencies.map(c => c.name);
    Object.values(x.extra).forEach(e => pick_(e.currency, money));
    const rate = Object.values(x.extra).some(e => e.currency !== x.currency) ? ledgerRate_(x) : 1;
    if (!rate) throw new Error('現在查不到匯率，多出的錢請先用跟金額一樣的幣別記。');
    const more = Object.fromEntries(
      Object.entries(x.extra).map(([n, e]) => [
        n,
        e.currency === x.currency ? e.amount : e.currency === money[0] ? e.amount * rate : e.amount / rate
      ])
    );
    const each = (x.amount - Object.values(more).reduce((a, b) => a + b, 0)) / x.share.length;
    if (each < 0) throw new Error('多出的錢加起來超過總金額了。');
    if (data.open) openOrder_(x, data, names, money);
    const row = ledgerAddExpense_(x);
    if (x.flag) PropertiesService.getScriptProperties().setProperty(askedKey_(x), cleanText_(data.by, 40));
    return { each: each, more: more, row: row, open: x.payer === EVERYONE || x.flag }; // each 是沒有多出的人要分擔多少，more 是多出的人再加多少
  });
}

// 自己加入這一團，或是認領名單上的名字
function webJoin(key, id, data) {
  return webWrite_(key, id, () => {
    const person = join_(data);
    return { tag: person.tag, name: person.name };
  });
}

// 改自己的名字，以前記過的也一起改。member 是只有自己的手機知道的 id
function webRename(key, id, member, name) {
  return webWrite_(key, id, () => {
    const person = rename_(member, name);
    return { tag: person.tag, name: person.name };
  });
}

function webClaimPayment(key, id, ref, data) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    const p = {
      name: pick_(cleanText_(data.name, 40), ledgerMembers_().filter(Boolean)),
      amount: cleanAmount_(data.amount),
      currency: pick_(
        cleanText_(data.currency, 20),
        ledgerOptions_().currencies.map(c => c.name)
      ),
      pay: pick_(cleanText_(data.pay, 20), PAYS),
      date: cleanDate_(data.date)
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
    const same = p =>
      p.name === data.name && p.date === data.date && p.currency === data.currency && Math.abs(p.amount - data.amount) < 0.001;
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
    const e = {
      amount: cleanAmount_(data.amount),
      currency: pick_(
        cleanText_(data.currency, 20),
        ledgerOptions_().currencies.map(c => c.name)
      )
    };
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
    const o = findOrder_(ref),
      asked = askedBy_(o);
    if (asked && asked !== by) throw new Error('只有' + asked + '可以改，這筆是他記的。');
    ledgerSetExtra_(o, '', null, false);
    forgetAsked_(o);
    return {};
  });
}

function webRemoveOrder(key, id, ref, by) {
  return webWrite_(key, id, () => {
    const o = findOrder_(ref);
    if (
      o.payments
        .map(p => p.name)
        .concat(Object.keys(o.extra))
        .some(n => n !== by)
    )
      throw new Error('已經有別人認領了，不能刪掉。');
    ledgerRemoveOrder_(o);
    forgetAsked_(o);
    return {};
  });
}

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
    pick_(
      x.currency,
      currencies.map(c => c.name)
    );
    const currency = currencies.find(c => c.name === x.currency);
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
    x.items = (data.items || []).map(v => ({
      date: cleanDay_(v.date),
      item: cleanText_(v.item, 40),
      amount: Number(v.amount),
      currency: cleanText_(v.currency, 20)
    }));
    ledgerRemoveRepayment_(x);
    return {};
  });
}

function webSavePhone(key, name, sub) {
  checkKey_(key);
  const slot = ledgerMembers_().indexOf(name);
  if (slot < 0) throw new Error('找不到這個名字，請重新整理網頁。');
  const endpoint = String((sub && sub.endpoint) || '');
  const keys = (sub && sub.keys) || {};
  if (endpoint.length > 1000 || !PUSH.HOSTS.test(endpoint)) throw new Error('這個瀏覽器的通知還沒有支援。');
  if (fromUrl64_(keys.p256dh).length !== 65 || fromUrl64_(keys.auth).length !== 16)
    throw new Error('通知的資料不完整，請再按一次。');
  PropertiesService.getScriptProperties().setProperty(
    phoneKey_(endpoint),
    JSON.stringify({ slot: slot, endpoint: endpoint, p256dh: keys.p256dh, auth: keys.auth })
  );
  return {};
}

function webRemovePhone(key, endpoint) {
  checkKey_(key);
  PropertiesService.getScriptProperties().deleteProperty(phoneKey_(String(endpoint)));
  return {};
}

function webTestPush(key, name) {
  checkKey_(key);
  const slot = ledgerMembers_().indexOf(name);
  const result = pushTo_(slot, '通知可以用了', '有人給你錢的時候，會像這樣通知你。');
  if (result.status !== 'sent')
    throw new Error('沒有送出去（' + (result.codes.join('、') || '這個人還沒有允許通知') + '）。請關掉通知，再重新允許一次。');
  return {};
}
