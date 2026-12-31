// ===== 帳本：新的旅行 =====
// 這個檔案決定帳怎麼存。分頁長什麼樣子（欄位、選單、預設內容）寫在 GitHub 的「templates/new-trip.json」，第一次設定時會照著建立。
// 總共七個分頁，試算表裡的其他分頁都不會碰：
//   分帳設定：有哪些人、消費類別、還錢方式、幣別、匯率來源（由人填）
//   分帳消費、分帳還錢：一列一筆，網站寫進來，也可以自己填
//   分帳付款：「誰先付」是「大家認領」的消費，每個人各付了多少
//   分帳行程：每天經過的每一個點，自己填，網站的「行程」會讀
//   時刻表：行程會搭到的每一段車，那一天的所有班次。平常看不到
//   分帳結果：誰欠誰多少，由程式算好寫上去，不要自己改
// 欄位是照第一列的名稱找的，所以可以換順序，也可以自己多加欄位，只是不能改名稱。

const BOOK = {
  SETTING: '分帳設定',
  EXPENSE: '分帳消費',
  PAID: '分帳付款',
  REPAY: '分帳還錢',
  PLAN: '分帳行程',
  OWN_PLAN: '行程',
  RIDES: '時刻表',
  RESULT: '分帳結果',
  LISTS: { MEMBER: '成員', TYPE: '消費類別', METHOD: '還錢方式', NAME: '設定', VALUE: '內容', ABOUT: '說明' },
  ROWS: 1000,
  TEMPLATE: 'templates/new-trip.json'
};
// 程式會用到的欄位
const EXPENSE_HEADERS = [
  '日期',
  '項目',
  '類別',
  '金額',
  '幣別',
  '付款方式',
  '匯率',
  '匯率來源',
  '誰先付',
  '誰要一起分',
  '誰多出多少',
  '有人要多出',
  '哪一站'
];
const PAID_HEADERS = ['日期', '訂單', '誰付', '金額', '幣別', '付款方式'];
const REPAY_HEADERS = ['日期', '誰給', '給誰', '金額', '幣別', '匯率', '匯率來源', '怎麼給', '結哪幾筆'];
const PLAN_HEADERS = ['日期', '時間', '地點', '待幾小時', '怎麼去下一站', '要幾分鐘', '備註', '雨天備案', '地圖', '查班次'];
const RIDE_HEADERS = ['日期', '起站', '終站', '路線', '車種', '搭幾分鐘', '出發時間', '資料來源', '查證日期'];
const NO_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];

// ----- 第一次設定 -----

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('分帳網站')
    .addItem('第一次設定', 'setUpWebsite')
    .addItem('看給大家的網址', 'showSiteUrl')
    .addToUi();
}

function showSiteUrl() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('給大家的網址', '請貼上「部署 > 管理部署作業」裡的網頁應用程式網址：', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const found = /\/s\/([\w-]+)\/exec/.exec(answer.getResponseText());
  ui.alert(
    found
      ? '把這個網址傳給一起去的人，不要公開貼出來：\n\n' + siteUrl_(found[1])
      : '這不是網頁應用程式的網址，要用結尾是 /exec 的那一個。'
  );
}

function ledgerSetUp_() {
  const book = SpreadsheetApp.getActive();
  const all = [
    [BOOK.SETTING, Object.values(BOOK.LISTS)],
    [BOOK.EXPENSE, EXPENSE_HEADERS],
    [BOOK.PAID, PAID_HEADERS],
    [BOOK.REPAY, REPAY_HEADERS],
    [planName_(), PLAN_HEADERS],
    [BOOK.RIDES, RIDE_HEADERS],
    [BOOK.RESULT, []]
  ];
  if (all.some(([n]) => !book.getSheetByName(n))) {
    const template = readTemplate_();
    template.sheets
      .filter(t => !book.getSheetByName(t.name === BOOK.PLAN ? planName_() : t.name))
      .forEach(t => makeSheet_(book, t, template)); // 已經有的分頁不會動
  }
  // 程式更新後多出來的欄位，加在最右邊
  all.forEach(([name, headers]) => {
    const sheet = book.getSheetByName(name),
      now = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    headers
      .filter(h => !now.includes(h))
      .forEach(h =>
        sheet
          .getRange(1, sheet.getLastColumn() + 1)
          .setValue(h)
          .setFontWeight('bold')
      );
  });
  SpreadsheetApp.flush();
  writeResult_();
}

// 行程的分頁。原本是「只有我」的團，就沿用裡面的「行程」分頁，欄位是一樣的
function planName_() {
  const book = SpreadsheetApp.getActive(),
    own = book.getSheetByName(BOOK.OWN_PLAN);
  if (book.getSheetByName(BOOK.PLAN) || !own || !own.getLastRow()) return BOOK.PLAN;
  const now = own.getRange(1, 1, 1, own.getLastColumn()).getValues()[0].map(String);
  return PLAN_HEADERS.every(h => now.includes(h)) ? BOOK.OWN_PLAN : BOOK.PLAN;
}

function readTemplate_() {
  const url = SITE + BOOK.TEMPLATE;
  try {
    return JSON.parse(UrlFetchApp.fetch(url).getContentText());
  } catch (err) {
    console.error(err);
    throw new Error('讀不到範本，請過幾分鐘再按一次「第一次設定」。範本在 ' + url);
  }
}

// 照範本建立一個分頁
function makeSheet_(book, sheetTemplate, { style, lists }) {
  const columns = sheetTemplate.columns;
  const sheet = book.insertSheet(sheetTemplate.name, book.getNumSheets());
  sheet
    .getRange(1, 1, 1, columns.length)
    .setValues([columns.map(c => c.name)])
    .setFontWeight('bold')
    .setBackground(style.header)
    .setFontColor(style.headerText);
  sheet.setFrozenRows(1);
  if (sheetTemplate.hidden) sheet.hideSheet();
  columns.forEach((c, i) => {
    const at = i + 1;
    if (c.width) sheet.setColumnWidth(at, c.width);
    if (c.note) sheet.getRange(1, at).setNote(c.note);
    if (c.input) sheet.getRange(2, at, c.input, 1).setBackground(style.input);
    if (c.check)
      sheet.getRange(2, at, BOOK.ROWS - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    if (typeof c.choices === 'string') choose_(sheet.getRange(2, at, BOOK.ROWS - 1, 1), lists[c.choices]);
    else if (c.choices)
      chooseFrom_(sheet.getRange(2, at, BOOK.ROWS - 1, 1), column_(book.getSheetByName(c.choices.sheet), c.choices.column));
    (c.rows || []).forEach((row, j) => {
      const cell = sheet.getRange(j + 2, at),
        { value, formula, choices } = Object(row) === row ? row : { value: row };
      if (formula) cell.setFormula(formula);
      else cell.setValue(value);
      if (choices) choose_(cell, lists[choices]);
    });
  });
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
  return sheet.getRange(2, position_(sheet, header), BOOK.ROWS - 1, 1);
}

function sheet_(name) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) throw new Error('找不到「' + name + '」分頁，請在試算表的選單按「分帳網站 > 第一次設定」。');
  return sheet;
}

// 每一列變成 { 欄位名稱: 內容, row: 第幾列 }。headers 是一定要有的欄位
function readRows_(name, headers) {
  const sheet = sheet_(name);
  const all = sheet.getDataRange().getValues();
  headers.forEach(h => position_(sheet, h));
  const titles = all[0].map(String);
  return all.slice(1).map((v, i) => Object.assign(Object.fromEntries(titles.map((h, k) => [h, v[k]])), { row: i + 2 }));
}

function setting_() {
  const rows = readRows_(BOOK.SETTING, Object.values(BOOK.LISTS));
  const list = title => rows.map(r => String(r[title]).trim());
  const value = Object.fromEntries(
    rows.filter(r => r[BOOK.LISTS.NAME] !== '').map(r => [r[BOOK.LISTS.NAME], r[BOOK.LISTS.VALUE]])
  );
  const money = text => {
    const m = /^(.+)（([A-Z]{3})）$/.exec(String(text));
    if (!m) throw new Error('「' + BOOK.SETTING + '」的幣別要從選單裡選。');
    return { name: m[1], unit: m[2] === 'TWD' ? '元' : m[1], digits: NO_CENTS.includes(m[2]) ? 0 : 2, code: m[2] };
  };
  const there = money(value['旅行當地的錢']),
    home = money(value['自己國家的錢']);
  const members = list(BOOK.LISTS.MEMBER);
  while (members.length && !members[members.length - 1]) members.pop();
  members.filter(Boolean).forEach((n, i, all) => {
    if (n.includes('、') || n === NOBODY || n === EVERYONE) throw new Error('「' + n + '」不能當作名字，請換一個寫法。');
    if (all.indexOf(n) !== i) throw new Error('有兩個人都叫「' + n + '」，請改成分得出來的名字。');
  });
  return {
    members: members,
    types: list(BOOK.LISTS.TYPE).filter(Boolean),
    methods: list(BOOK.LISTS.METHOD).filter(Boolean),
    there: there,
    home: home,
    single: there.code === home.code,
    from: value['匯率來源'],
    own: { 現金: Number(value['自己填的現金匯率']), 刷卡: Number(value['自己填的刷卡匯率']) },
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
      const res = UrlFetchApp.fetch(
        'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate&data_id=' +
          code +
          '&start_date=' +
          iso(14) +
          '&end_date=' +
          iso(0),
        { muteHttpExceptions: true }
      );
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
  const order =
    pay === '刷卡'
      ? [
          ['spot_sell', '即期賣出'],
          ['cash_sell', '現金賣出']
        ]
      : [
          ['cash_sell', '現金賣出'],
          ['spot_sell', '即期賣出']
        ];
  const found = order.find(([field]) => last[field] > 0);
  return found ? { rate: last[found[0]], name: '台銀' + found[1], source: last.date + ' 台銀' + found[1] } : null;
}

// 自己在試算表填的那幾列不會有匯率，打開網站時補上
function fillRates_() {
  const s = setting_();
  const zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  [
    [BOOK.EXPENSE, EXPENSE_HEADERS],
    [BOOK.REPAY, REPAY_HEADERS]
  ].forEach(([name, headers]) => {
    const sheet = sheet_(name);
    readRows_(name, headers)
      .filter(r => typeof r['金額'] === 'number' && r['匯率'] === '')
      .forEach(r => {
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
  const people = Object.fromEntries(s.members.filter(Boolean).map(n => [n, { paid: 0, share: 0, back: 0, home: 0, there: 0 }]));
  const skipped = [],
    waiting = [];
  const orders = Object.fromEntries(ledgerOrders_().map(o => [o.row, o]));
  let total = 0;
  const both = r => {
    const rate = s.single ? 1 : r['匯率'];
    if (typeof r['金額'] !== 'number' || !(r['金額'] > 0) || !(rate > 0)) return null;
    if (r['幣別'] === s.home.name) return { home: r['金額'], there: r['金額'] / rate };
    return r['幣別'] === s.there.name ? { home: r['金額'] * rate, there: r['金額'] } : null;
  };
  const used = r => ['日期', '項目', '誰給', '金額'].some(h => r[h] !== undefined && r[h] !== '');
  readRows_(BOOK.EXPENSE, EXPENSE_HEADERS)
    .filter(used)
    .forEach(r => {
      const m = both(r),
        payer = String(r['誰先付']).trim(),
        share = splitNames_(r['誰要一起分']);
      const extra = readExtra_(r['誰多出多少']) || { 看不懂: {} },
        rate = s.single ? 1 : r['匯率'];
      // 多出的錢換成跟「金額」一樣的幣別
      const more = n =>
        !extra[n]
          ? 0
          : extra[n].currency === r['幣別']
            ? extra[n].amount
            : extra[n].currency === s.there.name
              ? extra[n].amount * rate
              : extra[n].amount / rate;
      const each = (r['金額'] - Object.keys(extra).reduce((sum, n) => sum + more(n), 0)) / share.length; // 沒有多出的人要分擔多少
      const agreed =
        Object.keys(extra).every(n => share.includes(n) && [s.there.name, s.home.name].includes(extra[n].currency)) && each >= 0;
      if (
        !m ||
        !agreed ||
        !share.length ||
        share.some(n => !people[n]) ||
        (payer !== NOBODY && payer !== EVERYONE && !people[payer])
      )
        return skipped.push(BOOK.EXPENSE + ' 第 ' + r.row + ' 列');
      const o = orders[r.row],
        left = o ? left_(o) : 0;
      if (o && left < -tiny_(o)) return skipped.push(BOOK.EXPENSE + ' 第 ' + r.row + ' 列（付的錢超過總金額）');
      if (o && isOpen_(o))
        return waiting.push(
          o.item +
            '（' +
            [
              left > tiny_(o) ? '還差 ' + show_(left, o.currency === s.home.name ? s.home : s.there) : '',
              o.flag ? '多出待認領' : ''
            ]
              .filter(Boolean)
              .join('，') +
            '）'
        );
      const part = n => (each + more(n)) / r['金額'];
      total += m.home;
      share.forEach(n => {
        const p = people[n];
        p.share += m.home * part(n);
        if (payer === NOBODY) {
          p.paid += m.home * part(n);
          return;
        }
        p.home -= m.home * part(n);
        p.there -= m.there * part(n);
      });
      if (payer === NOBODY) return;
      (payer === EVERYONE ? o.payments.map(p => [p.name, inOrder_(o, p) / o.amount]) : [[payer, 1]]).forEach(([n, part]) => {
        people[n].paid += m.home * part;
        people[n].home += m.home * part;
        people[n].there += m.there * part;
      });
    });
  readRows_(BOOK.REPAY, REPAY_HEADERS)
    .filter(used)
    .forEach(r => {
      const m = both(r),
        from = people[String(r['誰給']).trim()],
        to = people[String(r['給誰']).trim()];
      if (!m || !from || !to || from === to) return skipped.push(BOOK.REPAY + ' 第 ' + r.row + ' 列');
      from.back += m.home;
      from.home += m.home;
      from.there += m.there;
      to.back -= m.home;
      to.home -= m.home;
      to.there -= m.there;
    });
  return { setting: s, people: people, total: total, skipped: skipped, waiting: waiting };
}

// 數字加上單位，例如「3,000 日圓」
function show_(n, c) {
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: c.digits }) + ' ' + c.unit;
}

// 「小明 3000 日圓、小華 500 台幣」變成 { 小明: { amount: 3000, currency: '日圓' }, ... }，看不懂就回傳 null
function readExtra_(text) {
  const parts = String(text)
    .split('、')
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => /^(.+?)\s+([\d,]+(?:\.\d+)?)\s*([^\s\d]+)$/.exec(p));
  return parts.includes(null)
    ? null
    : Object.fromEntries(parts.map(m => [m[1], { amount: Number(m[2].replace(/,/g, '')), currency: m[3] }]));
}

function writeExtra_(x) {
  return ledgerMembers_()
    .filter(n => x.extra[n])
    .map(n => n + ' ' + x.extra[n].amount + ' ' + x.extra[n].currency)
    .join('、');
}

function splitNames_(text) {
  return [
    ...new Set(
      String(text)
        .split(/[、,，]/)
        .map(n => n.trim())
        .filter(Boolean)
    )
  ];
}

function ledgerDebts_() {
  return debts_(balance_());
}

// 欠最多的人先給可以收回最多的人，轉帳次數最少
function debts_(b) {
  const s = b.setting,
    tiny = 0.5 / 10 ** s.home.digits;
  const side = sign =>
    Object.entries(b.people)
      .map(([n, p]) => ({ name: n, left: p.home * sign, person: p }))
      .filter(x => x.left >= tiny)
      .sort((x, y) => y.left - x.left);
  const give = side(-1),
    take = side(1),
    debts = [];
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
  const b = balance_(),
    s = b.setting,
    sheet = sheet_(BOOK.RESULT);
  const show = show_;
  const tiny = 0.5 / 10 ** s.home.digits;
  const people = Object.entries(b.people).map(([n, p]) => [
    n,
    show(p.paid, s.home),
    show(p.share, s.home),
    show(p.back, s.home),
    Math.abs(p.home) < tiny ? '已經打平' : (p.home > 0 ? '可以收回 ' : '還要給 ') + show(Math.abs(p.home), s.home)
  ]);
  const debts = debts_(b).map(d => [
    d.from,
    d.to,
    show(d.amounts[s.home.name], s.home),
    s.single ? '' : '或 ' + show(d.amounts[s.there.name], s.there)
  ]);
  const notes = ['總花費 ' + show(b.total, s.home)];
  if (b.waiting.length) notes.push('等大家認領，還沒算進去：' + b.waiting.join('、'));
  if (b.skipped.length)
    notes.push('這幾列資料不完整，沒有算進去：' + b.skipped.join('、') + '。只缺匯率的話，打開網站就會補上。');
  const height = Math.max(people.length, debts.length, 1) + 1 + notes.length;
  if (sheet.getMaxRows() < height + 1) sheet.insertRowsAfter(sheet.getMaxRows(), height + 1 - sheet.getMaxRows());
  sheet.getRange(2, 1, sheet.getMaxRows() - 1, 10).clearContent();
  if (people.length) sheet.getRange(2, 1, people.length, 5).setValues(people);
  if (debts.length) sheet.getRange(2, 7, debts.length, 4).setValues(debts);
  sheet.getRange(height - notes.length + 2, 1, notes.length, 1).setValues(notes.map(n => [n]));
}

// ----- 寫入 -----

// 內容前面加單引號，試算表才不會把文字當成公式或日期
function addRow_(name, headers, values) {
  const sheet = sheet_(name);
  const row =
    Math.max(
      1,
      ...readRows_(name, headers)
        .filter(r => Object.keys(r).some(h => h !== 'row' && r[h] !== '' && r[h] !== false))
        .map(r => r.row)
    ) + 1;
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
  const row = addRow_(BOOK.EXPENSE, EXPENSE_HEADERS, {
    日期: x.date,
    項目: x.item,
    類別: x.type,
    金額: x.amount,
    幣別: x.currency,
    付款方式: x.pay,
    匯率: found ? found.rate : '',
    匯率來源: found ? found.source : '',
    誰先付: x.payer || NOBODY,
    誰要一起分: x.share.join('、'),
    誰多出多少: writeExtra_(x),
    有人要多出: x.flag,
    哪一站: x.stop
  });
  if (x.paid) addPayment_(x.item, x.paid);
  writeResult_();
  return row;
}

// ----- 開放訂單 -----

function ledgerOrders_(all) {
  return (all || ledgerExpenses_())
    .filter(o => o.payer === EVERYONE || o.flag || Object.keys(o.extra).length)
    .filter(o => o.rate || o.payments.every(p => p.currency === o.currency));
}

function ledgerExpenses_() {
  const single = setting_().single,
    zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  const day = d => (isDate_(d) ? Utilities.formatDate(d, zone, 'yyyy-MM-dd') : '');
  const text = v => String(v).trim();
  const payments = readRows_(BOOK.PAID, PAID_HEADERS)
    .filter(r => r['金額'] > 0)
    .map(r => ({
      row: r.row,
      order: text(r['訂單']),
      date: day(r['日期']),
      name: text(r['誰付']),
      amount: r['金額'],
      currency: r['幣別'],
      pay: r['付款方式']
    }));
  return readRows_(BOOK.EXPENSE, EXPENSE_HEADERS)
    .filter(r => typeof r['金額'] === 'number' && r['金額'] > 0)
    .map(r => ({
      row: r.row,
      date: day(r['日期']),
      item: text(r['項目']),
      type: r['類別'],
      amount: r['金額'],
      currency: r['幣別'],
      pay: r['付款方式'],
      rate: single ? 1 : Number(r['匯率']) || 0,
      payer: text(r['誰先付']),
      share: splitNames_(r['誰要一起分']),
      extra: readExtra_(r['誰多出多少']) || {},
      flag: r['有人要多出'] === true,
      stop: text(r['哪一站']),
      payments:
        text(r['誰先付']) === EVERYONE ? payments.filter(p => p.order === text(r['項目'])).map(({ order, ...p }) => p) : []
    }));
}

function addPayment_(item, p) {
  addRow_(BOOK.PAID, PAID_HEADERS, { 日期: p.date, 訂單: item, 誰付: p.name, 金額: p.amount, 幣別: p.currency, 付款方式: p.pay });
}

function ledgerAddPayment_(o, p) {
  addPayment_(o.item, p);
  writeResult_();
}

function ledgerRemovePayment_(o, p) {
  sheet_(BOOK.PAID).deleteRow(p.row);
  writeResult_();
}

function ledgerSetStop_(o, stop) {
  const sheet = sheet_(BOOK.EXPENSE);
  sheet.getRange(o.row, position_(sheet, '哪一站')).setValue(stop && "'" + stop);
}

function ledgerSetExtra_(o, name, extra, flag) {
  const sheet = sheet_(BOOK.EXPENSE),
    all = Object.assign({}, o.extra);
  if (name) delete all[name];
  if (extra) all[name] = extra;
  const text = writeExtra_({ extra: all });
  sheet.getRange(o.row, position_(sheet, '誰多出多少')).setValue(text && "'" + text);
  sheet.getRange(o.row, position_(sheet, '有人要多出')).setValue(flag);
  writeResult_();
}

function ledgerRemoveOrder_(o) {
  o.payments
    .map(p => p.row)
    .sort((a, b) => b - a)
    .forEach(row => sheet_(BOOK.PAID).deleteRow(row));
  sheet_(BOOK.EXPENSE).deleteRow(o.row);
  writeResult_();
}

function ledgerAddRepayment_(x) {
  const s = setting_();
  let found = findRate_(s, x.date, '現金');
  if (x.settles && !s.single && x.settles.amounts[s.there.name] > 0) {
    found = { rate: x.settles.amounts[s.home.name] / x.settles.amounts[s.there.name], source: '還清時用欠款的平均匯率' };
  } else if (x.rate) {
    found = { rate: x.rate, source: '結清的那幾筆消費的匯率' };
  }
  addRow_(BOOK.REPAY, REPAY_HEADERS, {
    日期: x.date,
    誰給: x.from,
    給誰: x.to,
    金額: x.amount,
    幣別: x.currency,
    匯率: found ? found.rate : '',
    匯率來源: found ? found.source : '',
    怎麼給: x.method,
    結哪幾筆: itemsText_(x.items)
  });
  writeResult_();
}

function removeRow_(name, headers, day, wanted) {
  const found = readRows_(name, headers)
    .reverse()
    .find(
      r =>
        sameDay_(r['日期'], day) &&
        Object.entries(wanted).every(([h, v]) => (typeof v === 'number' ? Math.abs(r[h] - v) < 0.001 : String(r[h]) === v))
    );
  if (!found) throw new Error('找不到這一筆，可能已經有人在試算表改過了。');
  sheet_(name).deleteRow(found.row);
  writeResult_();
}

function ledgerRemoveExpense_(x) {
  removeRow_(BOOK.EXPENSE, EXPENSE_HEADERS, x.date, {
    項目: x.item,
    類別: x.type,
    金額: x.amount,
    幣別: x.currency,
    付款方式: x.pay,
    誰先付: x.payer || NOBODY,
    誰多出多少: writeExtra_(x)
  });
}

function ledgerRemoveRepayment_(x) {
  removeRow_(BOOK.REPAY, REPAY_HEADERS, x.date, {
    誰給: x.from,
    給誰: x.to,
    金額: x.amount,
    幣別: x.currency,
    結哪幾筆: itemsText_(x.items)
  });
}

function ledgerRepayments_() {
  const zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone(),
    text = v => String(v).trim();
  return readRows_(BOOK.REPAY, REPAY_HEADERS)
    .filter(r => typeof r['金額'] === 'number' && r['金額'] > 0)
    .map(r => ({
      date: isDate_(r['日期']) ? Utilities.formatDate(r['日期'], zone, 'yyyy-MM-dd') : '',
      from: text(r['誰給']),
      to: text(r['給誰']),
      amount: r['金額'],
      currency: r['幣別'],
      method: text(r['怎麼給']),
      items: readItems_(r['結哪幾筆'])
    }));
}

// ----- 每天的行程 -----

function ledgerPlan_() {
  const book = SpreadsheetApp.getActive(),
    sheet = book.getSheetByName(planName_()),
    days = {};
  if (!sheet || sheet.getLastRow() < 2) return [];
  const times = sheet.getRange(2, position_(sheet, '時間'), sheet.getLastRow() - 1, 1).getDisplayValues(); // 時間讀成畫面上的文字，才不會差幾分鐘
  const text = v => String(v).trim();
  readRows_(planName_(), PLAN_HEADERS)
    .filter(r => isDate_(r['日期']) && text(r['地點']))
    .forEach(r => {
      const date = Utilities.formatDate(r['日期'], book.getSpreadsheetTimeZone(), 'yyyy-MM-dd'),
        label = text(r['地點']);
      const day = (days[date] = days[date] || { date: date, steps: [] }),
        time = /^(\d{1,2}):(\d{2})/.exec(times[r.row - 2][0].trim());
      const at = /^(.+) \((?:[^)]*[站場])\)$/.exec(label),
        step = {
          time: time ? time[1].padStart(2, '0') + ':' + time[2] : '',
          label: label,
          name: at ? at[1] : label,
          kind: at ? 'via' : 'stop',
          stay: Number(r['待幾小時']) || 0,
          way: text(r['怎麼去下一站']),
          min: r['要幾分鐘'] === '' ? null : Number(r['要幾分鐘']) || 0,
          note: text(r['備註']),
          rain: text(r['雨天備案']),
          map: text(r['地圖']),
          info: text(r['查班次'])
        };
      if (/休息/.test(label)) step.rest = true; // 趕時間的時候可以縮短
      const last = day.steps[day.steps.length - 1];
      if (last && last.kind === 'via' && at && /^(地鐵|電車|公車)/.test(last.way)) last.to = at[1];
      day.steps.push(step);
    });
  return Object.keys(days)
    .sort()
    .map(d => days[d]);
}

// 班次很難自己填，所以新的旅行沒有時刻表。落後時，後面的行程會照原本的間隔往後移
function ledgerRides_() {
  if (!SpreadsheetApp.getActive().getSheetByName(BOOK.RIDES)) return [];
  const zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone(),
    text = v => String(v).trim();
  return readRows_(BOOK.RIDES, RIDE_HEADERS)
    .filter(r => isDate_(r['日期']) && /^\d+:\d/.test(text(r['出發時間'])))
    .map(r => ({
      date: Utilities.formatDate(r['日期'], zone, 'yyyy-MM-dd'),
      from: text(r['起站']),
      to: text(r['終站']),
      line: text(r['路線']),
      type: text(r['車種']),
      min: Number(r['搭幾分鐘']) || 0,
      times: text(r['出發時間'])
    }));
}

// 網站每次讀取前先做：補匯率，並把結果更新成最新的
function ledgerRefresh_() {
  fillRates_();
  writeResult_();
}

// ----- 直接在試算表改的時候 -----

function onEdit(e) {
  const name = e.range.getSheet().getName();
  if (![BOOK.SETTING, BOOK.EXPENSE, BOOK.PAID, BOOK.REPAY].includes(name)) return;
  withLock_(() => {
    if (name === BOOK.SETTING) renameMember_(e);
    if (name === BOOK.EXPENSE) renameOrder_(e);
    writeResult_();
  });
}

// 在「分帳設定」改名字時，把之前記過的名字一起改掉
function renameMember_(e) {
  if (!e.oldValue || !e.value || e.oldValue === e.value) return;
  if (e.range.getRow() < 2 || e.range.getColumn() !== position_(e.range.getSheet(), BOOK.LISTS.MEMBER)) return;
  renameInRecords_(String(e.oldValue).trim(), String(e.value).trim());
}

function renameInRecords_(old, now) {
  const inList = n => (n.trim() === old ? now : n);
  const inExtra = part => {
    const name = Object.keys(readExtra_(part) || {})[0];
    return name === old ? now + part.trim().slice(old.length) : part;
  };
  [
    [BOOK.EXPENSE, '誰先付', inList],
    [BOOK.EXPENSE, '誰要一起分', inList],
    [BOOK.EXPENSE, '誰多出多少', inExtra],
    [BOOK.PAID, '誰付', inList],
    [BOOK.REPAY, '誰給', inList],
    [BOOK.REPAY, '給誰', inList]
  ].forEach(([title, header, change]) => {
    const sheet = sheet_(title),
      column = position_(sheet, header),
      height = sheet.getLastRow() - 1;
    if (height < 1) return;
    const values = sheet.getRange(2, column, height, 1).getValues();
    values.forEach(([v], i) => {
      const text = String(v).split('、').map(change).join('、');
      if (text !== String(v)) sheet.getRange(i + 2, column).setValue("'" + text);
    });
  });
}

function memberCell_(slot) {
  return column_(sheet_(BOOK.SETTING), BOOK.LISTS.MEMBER).getCell(slot + 1, 1);
}

function ledgerAddMember_(name) {
  const slot = setting_().members.length;
  if (slot >= BOOK.ROWS - 1) throw new Error('名單滿了，請跟管理試算表的人說。');
  memberCell_(slot).setValue("'" + name);
  SpreadsheetApp.flush();
  writeResult_();
}

function ledgerRenameMember_(slot, old, now) {
  renameInRecords_(old, now);
  memberCell_(slot).setValue("'" + now);
  SpreadsheetApp.flush();
  writeResult_();
}

// 在「分帳消費」改項目名稱時，把付款的訂單名稱和還錢的「結哪幾筆」一起改掉
function renameOrder_(e) {
  const sheet = e.range.getSheet();
  if (!e.oldValue || !e.value || e.range.getColumn() !== position_(sheet, '項目')) return;
  const settled = sheet_(BOOK.REPAY),
    items = position_(settled, '結哪幾筆'),
    day = sheet.getRange(e.range.getRow(), position_(sheet, '日期')).getValue();
  readRows_(BOOK.REPAY, REPAY_HEADERS)
    .filter(r => r['結哪幾筆'] !== '')
    .forEach(r => {
      const list = readItems_(r['結哪幾筆']),
        hit = list.filter(v => v.item === String(e.oldValue).trim() && sameDay_(day, v.date.split('-').map(Number).join('/')));
      if (!hit.length) return;
      hit.forEach(v => {
        v.item = String(e.value).trim();
      });
      settled.getRange(r.row, items).setValue("'" + itemsText_(list));
    });
  if (sheet.getRange(e.range.getRow(), position_(sheet, '誰先付')).getValue() !== EVERYONE) return;
  const paid = sheet_(BOOK.PAID),
    at = position_(paid, '訂單');
  readRows_(BOOK.PAID, PAID_HEADERS)
    .filter(r => String(r['訂單']).trim() === String(e.oldValue).trim())
    .forEach(r => paid.getRange(r.row, at).setValue("'" + e.value));
}
