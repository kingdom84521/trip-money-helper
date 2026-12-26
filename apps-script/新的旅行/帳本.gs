// ===== 帳本：新的旅行 =====
// 這個檔案決定帳怎麼存。它會自己建立四個分頁，只讀寫這四個，試算表裡的其他分頁都不會碰：
//   分帳設定：有哪些人、消費類別、還錢方式、幣別、匯率來源（由人填）
//   分帳消費、分帳還錢：一列一筆，網站寫進來，也可以自己填
//   分帳結果：誰欠誰多少，由程式算好寫上去，不要自己改
// 欄位是照第一列的名稱找的，所以可以換順序，也可以自己多加欄位，只是不能改名稱。

const BOOK = {
  SETTING: '分帳設定', EXPENSE: '分帳消費', REPAY: '分帳還錢', RESULT: '分帳結果',
  NOBODY: '當場結清', PLANNED: '還沒付',
  LISTS: { MEMBER: '成員', TYPE: '消費類別', METHOD: '還錢方式', NAME: '設定', VALUE: '內容', ABOUT: '說明' },
  ROWS: 1000
};
const EXPENSE_HEADERS = ['日期', '項目', '類別', '金額', '幣別', '付款方式', '匯率', '匯率來源', '誰先付', '誰要一起分', '誰多出多少', '備註', '證據'];
const REPAY_HEADERS = ['日期', '誰給', '給誰', '金額', '幣別', '匯率', '匯率來源', '怎麼給', '備註', '證據'];
const CURRENCIES = ['日圓（JPY）', '韓元（KRW）', '美金（USD）', '歐元（EUR）', '英鎊（GBP）', '泰銖（THB）', '馬來幣（MYR）', '新加坡幣（SGD）',
  '越南盾（VND）', '港幣（HKD）', '人民幣（CNY）', '澳幣（AUD）', '台幣（TWD）'];
const NO_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];
const RATE_FROM = ['台灣銀行', 'Google 財經', '自己填'];

// ----- 第一次設定 -----

function onOpen() {
  SpreadsheetApp.getUi().createMenu('分帳網站')
    .addItem('第一次設定', 'setUpWebsite')
    .addItem('看給大家的網址', 'showSiteUrl')
    .addToUi();
}

function showSiteUrl() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('給大家的網址', '請貼上「部署 > 管理部署作業」裡的網頁應用程式網址：', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const found = /\/s\/([\w-]+)\/exec/.exec(answer.getResponseText());
  ui.alert(found ? '把這個網址傳給一起去的人，不要公開貼出來：\n\n' + siteUrl_(found[1]) : '這不是網頁應用程式的網址，要用結尾是 /exec 的那一個。');
}

function ledgerSetUp_() {
  const book = SpreadsheetApp.getActive();
  makeSheet_(book, BOOK.SETTING, Object.values(BOOK.LISTS), sheet => {
    const lists = [
      ['小明', '小華'],
      ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
      ['現金', '銀行轉帳', 'LINE Pay', '街口支付'],
      ['旅行當地的錢', '自己國家的錢', '匯率來源', '自己填的現金匯率', '自己填的刷卡匯率', 'Google 財經現在的匯率'],
      ['日圓（JPY）', '台幣（TWD）', '台灣銀行', 0, 0, ''],
      ['在國內旅行，就跟下面選一樣的', '欠款也會換算成這個幣別', '台灣銀行只能換算成台幣。現金用現金賣出，刷卡用即期賣出',
        '匯率來源選「自己填」才會用到。1 塊當地的錢換多少自己國家的錢', '匯率來源選「自己填」才會用到', '自動更新，不用填']
    ];
    lists.forEach((list, i) => sheet.getRange(2, i + 1, list.length, 1).setValues(list.map(v => [v])));
    sheet.getRange(7, 5).setFormula('=IFERROR(GOOGLEFINANCE("CURRENCY:"&REGEXEXTRACT(E2,"[A-Z]{3}")&REGEXEXTRACT(E3,"[A-Z]{3}")),1)');
    choose_(sheet.getRange(2, 5, 2, 1), CURRENCIES);
    choose_(sheet.getRange(4, 5), RATE_FROM);
    [sheet.getRange(2, 1, 100, 3), sheet.getRange(2, 5, 5, 1)].forEach(r => r.setBackground('#fff8e1'));
    sheet.setColumnWidth(4, 180).setColumnWidth(6, 460);
  });
  const names = book.getSheetByName(BOOK.SETTING);
  makeSheet_(book, BOOK.EXPENSE, EXPENSE_HEADERS, sheet => {
    choose_(column_(sheet, '付款方式'), PAYS);
    sheet.setColumnWidth(EXPENSE_HEADERS.indexOf('項目') + 1, 200).setColumnWidth(EXPENSE_HEADERS.indexOf('誰要一起分') + 1, 260);
    sheet.getRange(1, position_(sheet, '誰要一起分')).setNote('名字中間用「、」隔開');
    sheet.getRange(1, position_(sheet, '誰多出多少')).setNote('說好要多出錢的人、金額和幣別，例如加價住單人房，寫成「小明 3000 日圓、小華 500 台幣」，沒有就空著。金額是比其他人多出多少。先扣掉多出的，剩下的大家平分');
    sheet.getRange(1, position_(sheet, '誰先付')).setNote('大家當場各付各的，就填「' + BOOK.NOBODY + '」。先記下來但還沒付錢，就填「' + BOOK.PLANNED + '」，付了再改成付錢的人');
    chooseFrom_(column_(sheet, '類別'), names.getRange('B2:B'));
  });
  makeSheet_(book, BOOK.REPAY, REPAY_HEADERS, sheet => {
    chooseFrom_(column_(sheet, '誰給'), names.getRange('A2:A'));
    chooseFrom_(column_(sheet, '給誰'), names.getRange('A2:A'));
  });
  makeSheet_(book, BOOK.RESULT, ['成員', '已經先付', '應該分擔', '已還（收到是負數）', '結果', '還沒付的要分擔', '', '誰給', '給誰', '還要給', ''], () => {});
  SpreadsheetApp.flush();
  writeResult_();
}

// 分頁已經在的話就不動它，只檢查欄位名稱對不對
function makeSheet_(book, name, headers, fill) {
  const old = book.getSheetByName(name);
  if (old) {
    headers.filter(Boolean).forEach(h => position_(old, h));
    return;
  }
  const sheet = book.insertSheet(name, book.getNumSheets());
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#1d3f72').setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  fill(sheet);
}

function choose_(range, list) {
  range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
}

function chooseFrom_(range, source) {
  range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(source, true).setAllowInvalid(true).build());
}

// ----- 讀取 -----

function position_(sheet, header) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const at = headers.indexOf(header) + 1;
  if (!at) throw new Error('「' + sheet.getName() + '」第一列找不到「' + header + '」，請把欄位名稱改回來。');
  return at;
}

function column_(sheet, header) {
  return sheet.getRange(2, position_(sheet, header), BOOK.ROWS, 1);
}

function sheet_(name) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) throw new Error('找不到「' + name + '」分頁，請在試算表的選單按「分帳網站 > 第一次設定」。');
  return sheet;
}

// 每一列變成 { 欄位名稱: 內容, row: 第幾列 }
function readRows_(name, headers) {
  const sheet = sheet_(name);
  const all = sheet.getDataRange().getValues();
  headers.forEach(h => position_(sheet, h));
  const titles = all[0].map(String);
  return all.slice(1).map((v, i) => Object.assign(Object.fromEntries(headers.map(h => [h, v[titles.indexOf(h)]])), { row: i + 2 }));
}

function setting_() {
  const rows = readRows_(BOOK.SETTING, Object.values(BOOK.LISTS));
  const list = title => rows.map(r => String(r[title]).trim());
  const value = Object.fromEntries(rows.filter(r => r[BOOK.LISTS.NAME] !== '').map(r => [r[BOOK.LISTS.NAME], r[BOOK.LISTS.VALUE]]));
  const money = text => {
    const m = /^(.+)（([A-Z]{3})）$/.exec(String(text));
    if (!m) throw new Error('「' + BOOK.SETTING + '」的幣別要從選單裡選。');
    return { name: m[1], unit: m[2] === 'TWD' ? '元' : m[1], digits: NO_CENTS.includes(m[2]) ? 0 : 2, code: m[2] };
  };
  const there = money(value['旅行當地的錢']), home = money(value['自己國家的錢']);
  const members = list(BOOK.LISTS.MEMBER);
  while (members.length && !members[members.length - 1]) members.pop();
  members.filter(Boolean).forEach((n, i, all) => {
    if (n.includes('、') || n === BOOK.NOBODY || n === BOOK.PLANNED) throw new Error('「' + n + '」不能當作名字，請換一個寫法。');
    if (all.indexOf(n) !== i) throw new Error('有兩個人都叫「' + n + '」，請改成分得出來的名字。');
  });
  return {
    members: members, types: list(BOOK.LISTS.TYPE).filter(Boolean), methods: list(BOOK.LISTS.METHOD).filter(Boolean),
    there: there, home: home, single: there.code === home.code, from: value['匯率來源'],
    own: { '現金': Number(value['自己填的現金匯率']), '刷卡': Number(value['自己填的刷卡匯率']) },
    google: Number(value['Google 財經現在的匯率']) || 0
  };
}

function ledgerMembers_() {
  return setting_().members;
}

function ledgerOptions_() {
  const s = setting_();
  const show = c => ({ name: c.name, unit: c.unit, digits: c.digits });
  return { types: s.types, methods: s.methods, currencies: s.single ? [show(s.home)] : [show(s.there), show(s.home)] };
}

// ----- 匯率 -----

function ledgerRates_() {
  const s = setting_();
  if (s.single) return { rates: {}, rateNames: {} };
  const today = Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy/M/d');
  const found = PAYS.map(p => [p, findRate_(s, today, p)]);
  return {
    rates: Object.fromEntries(found.map(([p, r]) => [p, r ? r.rate : 0])),
    rateNames: Object.fromEntries(found.map(([p, r]) => [p, r ? r.name : '']))
  };
}

// 1 塊當地的錢換多少自己國家的錢。找不到就回傳 null，之後打開網站時會再補
function findRate_(s, day, pay) {
  if (s.single) return { rate: 1, name: '不用換算', source: '不用換算' };
  if (s.from === '自己填') {
    if (!(s.own[pay] > 0)) return null;
    return { rate: s.own[pay], name: '自己填的匯率', source: '自己填的匯率' };
  }
  const bank = s.from === '台灣銀行' && s.home.code === 'TWD' ? bankRate_(s.there.code, day, pay) : null;
  if (bank) return bank;
  return s.google > 0 ? { rate: s.google, name: 'Google 財經', source: 'Google 財經' } : null;
}

// 台灣銀行牌告匯率，資料來自 FinMind。假日沒有牌告，就用前一個營業日
function bankRate_(code, day, pay) {
  const cache = CacheService.getScriptCache();
  const name = 'rate_' + code + '_' + day;
  let rows = JSON.parse(cache.get(name) || 'null');
  if (!rows) {
    const [y, m, d] = day.split('/').map(Number);
    const iso = back => new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10);
    try {
      const res = UrlFetchApp.fetch('https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate&data_id=' + code +
        '&start_date=' + iso(14) + '&end_date=' + iso(0), { muteHttpExceptions: true });
      rows = JSON.parse(res.getContentText()).data.slice(-3);
      cache.put(name, JSON.stringify(rows), 3600);
    } catch (err) {
      console.error(err);
      return null;
    }
  }
  if (!rows.length) return null;
  const last = rows[rows.length - 1];
  // 有些幣別只有現金或只有即期，沒有的會寫 0
  const order = pay === '刷卡' ? [['spot_sell', '即期賣出'], ['cash_sell', '現金賣出']] : [['cash_sell', '現金賣出'], ['spot_sell', '即期賣出']];
  const found = order.find(([field]) => last[field] > 0);
  return found ? { rate: last[found[0]], name: '台銀' + found[1], source: last.date + ' 台銀' + found[1] } : null;
}

// 自己在試算表填的那幾列不會有匯率，打開網站時補上
function fillRates_() {
  const s = setting_();
  const zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  [[BOOK.EXPENSE, EXPENSE_HEADERS], [BOOK.REPAY, REPAY_HEADERS]].forEach(([name, headers]) => {
    const sheet = sheet_(name);
    readRows_(name, headers).filter(r => typeof r['金額'] === 'number' && r['匯率'] === '').forEach(r => {
      const day = Utilities.formatDate(isDate_(r['日期']) ? r['日期'] : new Date(), zone, 'yyyy/M/d');
      const found = findRate_(s, day, r['付款方式'] === '刷卡' ? '刷卡' : '現金');
      if (!found) return;
      sheet.getRange(r.row, position_(sheet, '匯率')).setValue(found.rate);
      sheet.getRange(r.row, position_(sheet, '匯率來源')).setValue(found.source);
    });
  });
}

// ----- 誰欠誰 -----

// 每個人在兩種幣別各算一次餘額，正的是可以收回，負的是要給別人
function balance_() {
  const s = setting_();
  const people = Object.fromEntries(s.members.filter(Boolean).map(n => [n, { paid: 0, share: 0, back: 0, plan: 0, home: 0, there: 0 }]));
  const skipped = [];
  let total = 0;
  const both = r => {
    const rate = s.single ? 1 : r['匯率'];
    if (typeof r['金額'] !== 'number' || !(r['金額'] > 0) || !(rate > 0)) return null;
    if (r['幣別'] === s.home.name) return { home: r['金額'], there: r['金額'] / rate };
    return r['幣別'] === s.there.name ? { home: r['金額'] * rate, there: r['金額'] } : null;
  };
  const used = r => ['日期', '項目', '誰給', '金額'].some(h => r[h] !== undefined && r[h] !== '');
  readRows_(BOOK.EXPENSE, EXPENSE_HEADERS).filter(used).forEach(r => {
    const m = both(r), payer = String(r['誰先付']).trim(), share = splitNames_(r['誰要一起分']);
    const extra = readExtra_(r['誰多出多少']) || { 看不懂: {} }, rate = s.single ? 1 : r['匯率'];
    // 多出的錢換成跟「金額」一樣的幣別
    const more = n => !extra[n] ? 0 : extra[n].currency === r['幣別'] ? extra[n].amount : extra[n].currency === s.there.name ? extra[n].amount * rate : extra[n].amount / rate;
    const each = (r['金額'] - Object.keys(extra).reduce((sum, n) => sum + more(n), 0)) / share.length; // 沒有多出的人要分擔多少
    const agreed = Object.keys(extra).every(n => share.includes(n) && [s.there.name, s.home.name].includes(extra[n].currency)) && each >= 0;
    if (!m || !agreed || !share.length || share.some(n => !people[n]) || (![BOOK.NOBODY, BOOK.PLANNED].includes(payer) && !people[payer])) return skipped.push(BOOK.EXPENSE + ' 第 ' + r.row + ' 列');
    const part = n => (each + more(n)) / r['金額'];
    if (payer === BOOK.PLANNED) return share.forEach(n => { people[n].plan += m.home * part(n); }); // 還沒付錢，先不算誰欠誰
    total += m.home;
    share.forEach(n => {
      const p = people[n];
      p.share += m.home * part(n);
      if (payer === BOOK.NOBODY) { p.paid += m.home * part(n); return; }
      p.home -= m.home * part(n);
      p.there -= m.there * part(n);
    });
    if (payer === BOOK.NOBODY) return;
    people[payer].paid += m.home;
    people[payer].home += m.home;
    people[payer].there += m.there;
  });
  readRows_(BOOK.REPAY, REPAY_HEADERS).filter(used).forEach(r => {
    const m = both(r), from = people[String(r['誰給']).trim()], to = people[String(r['給誰']).trim()];
    if (!m || !from || !to || from === to) return skipped.push(BOOK.REPAY + ' 第 ' + r.row + ' 列');
    from.back += m.home; from.home += m.home; from.there += m.there;
    to.back -= m.home; to.home -= m.home; to.there -= m.there;
  });
  return { setting: s, people: people, total: total, skipped: skipped };
}

// 「小明 3000 日圓、小華 500 台幣」變成 { 小明: { amount: 3000, currency: '日圓' }, ... }，看不懂就回傳 null
function readExtra_(text) {
  const parts = String(text).split('、').map(p => p.trim()).filter(Boolean).map(p => /^(.+?)\s+([\d,]+(?:\.\d+)?)\s*([^\s\d]+)$/.exec(p));
  return parts.includes(null) ? null : Object.fromEntries(parts.map(m => [m[1], { amount: Number(m[2].replace(/,/g, '')), currency: m[3] }]));
}

function writeExtra_(x) {
  return ledgerMembers_().filter(n => x.extra[n]).map(n => n + ' ' + x.extra[n].amount + ' ' + x.extra[n].currency).join('、');
}

function splitNames_(text) {
  return [...new Set(String(text).split(/[、,，]/).map(n => n.trim()).filter(Boolean))];
}

function ledgerDebts_() {
  return debts_(balance_());
}

// 欠最多的人先給可以收回最多的人，轉帳次數最少
function debts_(b) {
  const s = b.setting, tiny = 0.5 / 10 ** s.home.digits;
  const side = sign => Object.entries(b.people).map(([n, p]) => ({ name: n, left: p.home * sign, person: p }))
    .filter(x => x.left >= tiny).sort((x, y) => y.left - x.left);
  const give = side(-1), take = side(1), debts = [];
  give.forEach(g => {
    // 用他自己欠款的平均匯率換算，給哪一種錢都能剛好還清
    const mine = g.person.home / g.person.there;
    const rate = s.single ? 1 : mine > 0 && isFinite(mine) ? mine : 0;
    take.forEach(t => {
      const n = Math.min(g.left, t.left);
      if (n < tiny) return;
      g.left -= n;
      t.left -= n;
      const amounts = { [s.home.name]: n };
      if (!s.single) amounts[s.there.name] = rate ? n / rate : 0;
      debts.push({ from: g.name, to: t.name, amounts: amounts });
    });
  });
  return debts;
}

// 把結果寫到「分帳結果」，讓不開網站的人也看得到
function writeResult_() {
  const b = balance_(), s = b.setting, sheet = sheet_(BOOK.RESULT);
  const show = (n, c) => Number(n).toLocaleString('en-US', { maximumFractionDigits: c.digits }) + ' ' + c.unit;
  const tiny = 0.5 / 10 ** s.home.digits;
  const people = Object.entries(b.people).map(([n, p]) => [n, show(p.paid, s.home), show(p.share, s.home), show(p.back, s.home),
    Math.abs(p.home) < tiny ? '已經打平' : (p.home > 0 ? '可以收回 ' : '還要給 ') + show(Math.abs(p.home), s.home), show(p.plan, s.home)]);
  const debts = debts_(b).map(d => [d.from, d.to, show(d.amounts[s.home.name], s.home), s.single ? '' : '或 ' + show(d.amounts[s.there.name], s.there)]);
  const notes = ['總花費 ' + show(b.total, s.home)];
  if (b.skipped.length) notes.push('這幾列資料不完整，沒有算進去：' + b.skipped.join('、') + '。只缺匯率的話，打開網站就會補上。');
  const height = Math.max(people.length, debts.length, 1) + 1 + notes.length;
  if (sheet.getMaxRows() < height + 1) sheet.insertRowsAfter(sheet.getMaxRows(), height + 1 - sheet.getMaxRows());
  sheet.getRange(2, 1, sheet.getMaxRows() - 1, 11).clearContent();
  if (people.length) sheet.getRange(2, 1, people.length, 6).setValues(people);
  if (debts.length) sheet.getRange(2, 8, debts.length, 4).setValues(debts);
  sheet.getRange(height - notes.length + 2, 1, notes.length, 1).setValues(notes.map(n => [n]));
}

// ----- 寫入 -----

// 內容前面加單引號，試算表才不會把文字當成公式或日期
function addRow_(name, headers, values, at) { // at 有值就改寫那一列
  const sheet = sheet_(name);
  const row = at || Math.max(1, ...readRows_(name, headers).filter(r => headers.some(h => r[h] !== '')).map(r => r.row)) + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows());
  Object.entries(values).forEach(([header, value]) => {
    sheet.getRange(row, position_(sheet, header)).setValue(typeof value === 'string' && header !== '日期' ? "'" + value : value);
  });
  SpreadsheetApp.flush();
  return row;
}

function ledgerRate_(x) {
  const found = findRate_(setting_(), x.date, x.pay);
  return found ? found.rate : 0;
}

function ledgerAddExpense_(x) {
  const found = findRate_(setting_(), x.date, x.pay);
  addRow_(BOOK.EXPENSE, EXPENSE_HEADERS, {
    '日期': x.date, '項目': x.item, '類別': x.type, '金額': x.amount, '幣別': x.currency, '付款方式': x.pay,
    '匯率': found ? found.rate : '', '匯率來源': found ? found.source : '',
    '誰先付': payerText_(x), '誰要一起分': x.share.join('、'),
    '誰多出多少': writeExtra_(x)
  }, x.plan ? findRow_(BOOK.EXPENSE, EXPENSE_HEADERS, x.plan.date, expenseMatch_(x.plan)) : 0);
  writeResult_();
}

function ledgerAddRepayment_(x) {
  const s = setting_();
  let found = findRate_(s, x.date, '現金');
  if (x.settles && !s.single && x.settles.amounts[s.there.name] > 0) {
    found = { rate: x.settles.amounts[s.home.name] / x.settles.amounts[s.there.name], source: '還清時用欠款的平均匯率' };
  }
  addRow_(BOOK.REPAY, REPAY_HEADERS, {
    '日期': x.date, '誰給': x.from, '給誰': x.to, '金額': x.amount, '幣別': x.currency,
    '匯率': found ? found.rate : '', '匯率來源': found ? found.source : '', '怎麼給': x.method
  });
  writeResult_();
}

function findRow_(name, headers, day, wanted) {
  const found = readRows_(name, headers).reverse().find(r => sameDay_(r['日期'], day) &&
    Object.entries(wanted).every(([h, v]) => typeof v === 'function' ? v(r[h]) : typeof v === 'number' ? Math.abs(r[h] - v) < 0.001 : String(r[h]) === v));
  if (!found) throw new Error('找不到這一筆，可能已經有人在試算表改過了。');
  return found.row;
}

function removeRow_(name, headers, day, wanted) {
  sheet_(name).deleteRow(findRow_(name, headers, day, wanted));
  writeResult_();
}

function payerText_(x) {
  return x.planned ? BOOK.PLANNED : x.payer || BOOK.NOBODY;
}

function ledgerPlans_() {
  const names = ledgerMembers_().filter(Boolean);
  return readRows_(BOOK.EXPENSE, EXPENSE_HEADERS)
    .filter(r => r['誰先付'] === BOOK.PLANNED && isDate_(r['日期']) && r['金額'] > 0)
    .map(r => ({
      date: webDate_(r['日期']), item: String(r['項目']), type: String(r['類別']), amount: r['金額'], currency: String(r['幣別']), pay: String(r['付款方式']),
      payer: '', planned: true, rate: Number(r['匯率']) || 0, share: names.filter(n => splitNames_(r['誰要一起分']).includes(n)), extra: readExtra_(r['誰多出多少']) || {}
    }))
    .filter(x => x.share.length);
}

function ledgerRemoveExpense_(x) {
  removeRow_(BOOK.EXPENSE, EXPENSE_HEADERS, x.date, expenseMatch_(x));
}

function expenseMatch_(x) {
  return {
    '項目': x.item, '類別': x.type, '金額': x.amount, '幣別': x.currency, '付款方式': x.pay, '誰先付': payerText_(x),
    '誰多出多少': text => writeExtra_({ extra: readExtra_(text) || {} }) === writeExtra_(x) // 自己填的寫法可能有逗號或空格
  };
}

function ledgerRemoveRepayment_(x) {
  removeRow_(BOOK.REPAY, REPAY_HEADERS, x.date, { '誰給': x.from, '給誰': x.to, '金額': x.amount, '幣別': x.currency });
}

// 網站每次讀取前先做：補匯率，並把結果更新成最新的
function ledgerRefresh_() {
  fillRates_();
  writeResult_();
}

// ----- 直接在試算表改的時候 -----

function onEdit(e) {
  const name = e.range.getSheet().getName();
  if (![BOOK.SETTING, BOOK.EXPENSE, BOOK.REPAY].includes(name)) return;
  withLock_(() => {
    if (name === BOOK.SETTING) renameMember_(e);
    if (name === BOOK.EXPENSE) payPlan_(e);
    writeResult_();
  });
}

// 把「還沒付」改成付錢的人：日期改成今天，匯率清掉，打開網站時會補上今天的
function payPlan_(e) {
  const sheet = e.range.getSheet(), row = e.range.getRow();
  if (e.oldValue !== BOOK.PLANNED || !e.value || e.range.getColumn() !== position_(sheet, '誰先付')) return;
  sheet.getRange(row, position_(sheet, '日期')).setValue(Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy/M/d'));
  sheet.getRange(row, position_(sheet, '匯率')).clearContent();
  sheet.getRange(row, position_(sheet, '匯率來源')).clearContent();
}

// 在「分帳設定」改名字時，把之前記過的名字一起改掉
function renameMember_(e) {
  if (!e.oldValue || !e.value || e.oldValue === e.value) return;
  if (e.range.getRow() < 2 || e.range.getColumn() !== position_(e.range.getSheet(), BOOK.LISTS.MEMBER)) return;
  const old = String(e.oldValue).trim(), now = String(e.value).trim();
  const replace = (name, header) => {
    const sheet = sheet_(name);
    const height = sheet.getLastRow() - 1;
    if (height < 1) return;
    const range = sheet.getRange(2, position_(sheet, header), height, 1);
    range.setValues(range.getValues().map(([v]) => [String(v).split('、').map(n => n.trim() === old ? now : n.trim().startsWith(old + ' ') ? now + n.trim().slice(old.length) : n).join('、')]));
  };
  replace(BOOK.EXPENSE, '誰先付');
  replace(BOOK.EXPENSE, '誰要一起分');
  replace(BOOK.EXPENSE, '誰多出多少');
  replace(BOOK.REPAY, '誰給');
  replace(BOOK.REPAY, '給誰');
}
