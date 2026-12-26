// ===== 分帳網站 =====
// 網站（https://github.com/kingdom84521/trip-split）把消費和還錢送到這裡，由這裡檢查內容、呼叫「帳本」寫進試算表。
// 這個檔案不知道帳怎麼存。怎麼存由「帳本.gs」決定，它要提供這些函式：
//   ledgerSetUp_()              第一次設定
//   ledgerRefresh_()            網站讀取之前先做的事，例如補上缺的匯率
//   ledgerMembers_()            所有人的名字，順序固定。空著的位置回傳空字串
//   ledgerOptions_()            { types, methods, currencies }
//   ledgerRates_()              { rates, rateNames }
//   ledgerRate_(x)              這筆消費會用的匯率，查不到就回傳 0
//   ledgerDebts_()              [{ from, to, amounts }]
//   ledgerAddExpense_(x)        寫一筆消費。x.extra 是說好要多出的人各多出多少，例如 { 小明: { amount: 3000, currency: '日圓' } }。
//                               x.planned 是先記下來、還沒付錢。x.plan 有值，代表要改寫這筆原本還沒付的消費
//   ledgerPlans_()              還沒付錢的消費，格式跟 x 一樣，日期寫成 2027-02-21
//   ledgerRemoveExpense_(x)     刪掉內容一樣的最後一筆消費
//   ledgerAddRepayment_(x)      寫一筆還錢。x.settles 有值，代表剛好把那筆欠款還清
//   ledgerRemoveRepayment_(x)   刪掉內容一樣的最後一筆還錢
// 改完程式要重新部署一個版本，網站才會用到新的程式。

const SITE = 'https://kingdom84521.github.io/trip-split/';
const SITE_KEY = 'website_key'; // 通行碼。沒有通行碼的人看不到也不能記
const PAYS = ['現金', '刷卡'];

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
  const allowed = { webLoad, webSaveExpense, webSaveRepayment, webUndoExpense, webUndoRepayment, webSavePhone, webRemovePhone, webTestPush };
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
  return webState_();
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
    if (x.payer) pick_(x.payer, names);
    if (x.planned && x.payer) throw new Error('還沒付錢的消費不能選誰先付。');
    if (data.plan) x.plan = cleanExpense_(data.plan);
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
    ledgerAddExpense_(x);
    return { each: each, more: more }; // each 是沒有多出的人要分擔多少，more 是多出的人再加多少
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
    if (!x.method) throw new Error('請填怎麼給的。');
    const currency = currencies[currencies.findIndex(c => c.name === pick_(x.currency, currencies.map(c => c.name)))];
    // 剛好還清時，用欠款原本的數字，才不會剩下零頭
    const debt = ledgerDebts_().find(d => d.from === x.from && d.to === x.to);
    if (debt && Math.abs(debt.amounts[x.currency] - x.amount) <= 0.5 / 10 ** currency.digits) {
      x.amount = debt.amounts[x.currency];
      x.settles = debt;
    }
    ledgerAddRepayment_(x);
    return { amount: x.amount, notice: notifyPayee_(x, data.by) };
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
    ledgerRemoveRepayment_(cleanRepayment_(data));
    return {};
  });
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

function webState_() {
  return Object.assign({
    title: SpreadsheetApp.getActive().getName(),
    names: ledgerMembers_().filter(Boolean),
    debts: ledgerDebts_(),
    planned: ledgerPlans_(),
    pushKey: PropertiesService.getScriptProperties().getProperty(PUSH.PUBLIC) || ''
  }, ledgerOptions_(), ledgerRates_());
}

function cleanExpense_(data) {
  return {
    date: cleanDate_(data.date), item: cleanText_(data.item, 40), type: cleanText_(data.type, 20), amount: cleanAmount_(data.amount),
    currency: cleanText_(data.currency, 20), pay: cleanText_(data.pay, 20), payer: cleanText_(data.payer, 40), planned: data.planned === true,
    extra: cleanExtra_(data.extra)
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

function webDate_(value) {
  return Utilities.formatDate(value, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

function sameDay_(value, day) {
  return isDate_(value) && Utilities.formatDate(value, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy/M/d') === day;
}
