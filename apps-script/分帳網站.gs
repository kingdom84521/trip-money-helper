// ===== 分帳網站 =====
// 大家用手機打開網站，把消費和還錢記進「消費紀錄」和「分帳」。
// 畫面放在 https://github.com/kingdom84521/trip-split ，很多趟旅行共用同一個網站。
// 這裡負責讀寫這一份試算表，並告訴網站這趟旅行有哪些人、幣別和類別。
// 每次改完程式，都要重新部署一個版本，網站才會用到新的程式。
// 網址後面的 k 是通行碼，沒有通行碼的人看不到也不能記。

const WEB = {
  KEY: 'website_key',
  METHOD: 12, // 還錢紀錄的「怎麼給」
  NOBODY: '當場結清',
  TYPES: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
  METHODS: ['現金', '銀行轉帳', 'LINE Pay', '街口支付'],
  // 第一個是當地的錢，第二個是自己國家的錢。digits 是要顯示到小數第幾位
  CURRENCIES: [{ name: '日圓', unit: '日圓', digits: 0 }, { name: '台幣', unit: '元', digits: 0 }]
};

// 第一次使用時在這裡按「執行」：會要求授權，並產生通行碼
function setUpWebsite() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(WEB.KEY)) props.setProperty(WEB.KEY, Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  setUpPush_();
  UrlFetchApp.getRequest(PUSH.SITE); // 這一行只是讓 Google 一起要求對外連線的權限
  console.log('網站可以用了。');
  console.log('給大家的網址（把「部署作業ID」換成「部署 > 管理部署作業」裡的那一串）：');
  console.log(PUSH.SITE + '?s=部署作業ID&k=' + props.getProperty(WEB.KEY));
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
  return HtmlService.createHtmlOutput('<p style="font:18px/1.7 sans-serif;padding:24px">分帳網站搬家了，請用新的網址打開。</p>')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function isKey_(key) {
  const real = PropertiesService.getScriptProperties().getProperty(WEB.KEY);
  return !!real && key === real;
}

// ----- 網頁會呼叫的函式 -----

function webLoad(key) {
  checkKey_(key);
  return webState_();
}

function webSaveExpense(key, id, data) {
  return webWrite_(key, id, book => {
    const names = memberNames_(book);
    const item = cleanText_(data.item, 40);
    if (!item) throw new Error('請填買了什麼。');
    const amount = cleanAmount_(data.amount);
    const type = pick_(data.type, WEB.TYPES);
    const currency = pick_(data.currency, WEB.CURRENCIES.map(c => c.name));
    const pay = pick_(data.pay, ['現金', '刷卡']);
    const payer = data.payer ? pick_(data.payer, names.filter(Boolean)) : WEB.NOBODY;
    const share = names.map(n => !!n && (data.share || []).includes(n));
    if (!share.includes(true)) throw new Error('請選誰要一起分。');

    const sheet = book.getSheetByName(EXPENSE.SHEET);
    const row = emptyRow_(sheet, EXPENSE.FIRST_ROW, [EXPENSE.DATE, EXPENSE.ITEM, EXPENSE.AMOUNT, EXPENSE.PAYER]);
    sheet.getRange(row, EXPENSE.DATE, 1, 6).setValues([[cleanDate_(data.date), "'" + item, type, amount, currency, pay]]);
    sheet.getRange(row, EXPENSE.PAYER, 1, 1 + MEMBER_COUNT).setValues([[payer].concat(share)]);
    completeExpense_(book, sheet, row, false, false);
    SpreadsheetApp.flush();
    const each = sheet.getRange(row, EXPENSE.MEMBER + MEMBER_COUNT, 1, 2).getValues()[0]; // 每人分擔：元、日圓
    return { each: Number(currency === WEB.CURRENCIES[0].name ? each[1] : each[0]) || amount / share.filter(Boolean).length };
  });
}

function webSaveRepayment(key, id, data) {
  return webWrite_(key, id, book => {
    const names = memberNames_(book);
    const from = pick_(data.from, names.filter(Boolean));
    const to = pick_(data.to, names.filter(Boolean));
    if (from === to) throw new Error('給錢和收錢的人不能是同一個人。');
    const currency = pick_(data.currency, WEB.CURRENCIES.map(c => c.name));
    const method = cleanText_(data.method, 20);
    if (!method) throw new Error('請填怎麼給的。');
    let amount = cleanAmount_(data.amount);

    // 剛好還清時，用結算的金額和匯率，才不會剩下零頭
    const debt = webDebts_(book).find(d => d.from === from && d.to === to);
    const full = debt && (currency === WEB.CURRENCIES[0].name ? debt.jpy : debt.twd);
    const settled = !!full && Math.abs(full - amount) <= 0.5;
    if (settled) amount = full;

    const sheet = book.getSheetByName(REPAY.SHEET);
    const row = emptyRow_(sheet, REPAY.FIRST_ROW, [REPAY.DATE, REPAY.FROM, REPAY.TO, REPAY.AMOUNT]);
    sheet.getRange(row, REPAY.DATE, 1, 5).setValues([[cleanDate_(data.date), from, to, amount, currency]]);
    sheet.getRange(row, WEB.METHOD).setValue("'" + method);
    if (settled && debt.jpy > 0) {
      sheet.getRange(row, REPAY.RATE).setValue(debt.twd / debt.jpy).setNote('結算用的匯率（每一筆消費匯率的平均）');
    } else {
      completeRepayment_(book, sheet, row, false);
    }
    SpreadsheetApp.flush();
    return { amount: amount, notice: notifyPayee_(book, names, { from, to, amount, currency, method, by: data.by }) };
  });
}

// 刪掉剛剛記的那一筆。內容完全一樣的兩筆，刪哪一筆結果都相同
function webUndoExpense(key, id, data) {
  return webWrite_(key, id, book => {
    const sheet = book.getSheetByName(EXPENSE.SHEET);
    const row = lastMatch_(book, sheet, EXPENSE.FIRST_ROW, EXPENSE.PAYER, data, [
      [EXPENSE.ITEM, cleanText_(data.item, 40)], [EXPENSE.TYPE, data.type], [EXPENSE.AMOUNT, cleanAmount_(data.amount)],
      [EXPENSE.CURRENCY, data.currency], [EXPENSE.PAY, data.pay], [EXPENSE.PAYER, data.payer || WEB.NOBODY]]);
    sheet.getRange(row, EXPENSE.DATE, 1, EXPENSE.RATE).clearContent();
    sheet.getRange(row, EXPENSE.RATE).clearNote();
    sheet.getRange(row, EXPENSE.PAYER).clearContent();
    sheet.getRange(row, EXPENSE.MEMBER, 1, MEMBER_COUNT).setValues([new Array(MEMBER_COUNT).fill(false)]);
    return {};
  });
}

function webUndoRepayment(key, id, data) {
  return webWrite_(key, id, book => {
    const sheet = book.getSheetByName(REPAY.SHEET);
    const row = lastMatch_(book, sheet, REPAY.FIRST_ROW, REPAY.RATE, data, [
      [REPAY.FROM, data.from], [REPAY.TO, data.to], [REPAY.AMOUNT, cleanAmount_(data.amount)], [REPAY.CURRENCY, data.currency]]);
    sheet.getRange(row, REPAY.DATE, 1, REPAY.RATE).clearContent();
    sheet.getRange(row, REPAY.RATE).clearNote();
    sheet.getRange(row, WEB.METHOD).clearContent();
    return {};
  });
}

// ----- 共用 -----

function checkKey_(key) {
  if (!isKey_(String(key))) throw new Error('這個網址不能用了，請跟傳給你的人要新的網址。');
}

// 一次只寫一筆。同一個 id 送兩次（網路斷掉重按）只會記一次
function webWrite_(key, id, work) {
  checkKey_(key);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('現在有人也在記，請再按一次。');
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'done_' + String(id).slice(0, 60);
    const done = cache.get(cacheKey);
    const result = done ? JSON.parse(done) : work(SpreadsheetApp.getActive());
    if (!done) cache.put(cacheKey, JSON.stringify(result), 21600);
    SpreadsheetApp.flush();
    result.state = webState_();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function webState_() {
  const book = SpreadsheetApp.getActive();
  const names = memberNames_(book);
  const rates = book.getSheetByName(SETTLE.SHEET).getRange('Q1:Q2').getValues();
  const amounts = d => ({ [WEB.CURRENCIES[0].name]: d.jpy, [WEB.CURRENCIES[1].name]: d.twd });
  return {
    title: book.getName(),
    names: names.filter(Boolean),
    types: WEB.TYPES,
    methods: WEB.METHODS,
    currencies: WEB.CURRENCIES,
    rates: { '現金': Number(rates[0][0]) || 0, '刷卡': Number(rates[1][0]) || 0 },
    rateNames: { '現金': '台銀現金賣出', '刷卡': '台銀即期賣出' },
    debts: webDebts_(book).map(d => ({ from: d.from, to: d.to, amounts: amounts(d) })),
    pushKey: PropertiesService.getScriptProperties().getProperty(PUSH.PUBLIC) || ''
  };
}

function memberNames_(book) {
  return book.getSheetByName(SETTLE.SHEET).getRange(SETTLE.FIRST_ROW, SETTLE.NAME, MEMBER_COUNT, 1).getValues().map(v => String(v[0]));
}

function webDebts_(book) {
  return book.getSheetByName(SETTLE.SHEET).getRange(SETTLE.FIRST_ROW, SETTLE.FROM, SETTLE.LAST_ROW - SETTLE.FIRST_ROW + 1, 4).getValues()
    .filter(v => v[0] && v[1] && typeof v[2] === 'number')
    .map(v => ({ from: String(v[0]), to: String(v[1]), twd: v[2], jpy: typeof v[3] === 'number' ? v[3] : 0 }));
}

function emptyRow_(sheet, firstRow, columns) {
  const rows = sheet.getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, Math.max(...columns)).getValues();
  const index = rows.findIndex(v => columns.every(c => v[c - 1] === ''));
  if (index < 0) throw new Error('試算表的列用完了，請跟管理試算表的人說。');
  return firstRow + index;
}

function lastMatch_(book, sheet, firstRow, width, data, conditions) {
  const tz = book.getSpreadsheetTimeZone();
  const date = cleanDate_(data.date);
  const rows = sheet.getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, width).getValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = rows[i];
    if (!(v[0] instanceof Date) || Utilities.formatDate(v[0], tz, 'yyyy/M/d') !== date) continue;
    if (conditions.every(([c, want]) => typeof want === 'number' ? Math.abs(v[c - 1] - want) < 0.01 : String(v[c - 1]) === String(want))) return firstRow + i;
  }
  throw new Error('找不到這一筆，可能已經有人在試算表改過了。');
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

function cleanDate_(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!m) throw new Error('請選哪一天。');
  return m[1] + '/' + Number(m[2]) + '/' + Number(m[3]);
}