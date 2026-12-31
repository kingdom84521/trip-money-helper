// ===== 帳本：大阪京都 =====
// 這份試算表比網站早做好，帳存在「消費紀錄」、「付款紀錄」和「分帳」三個分頁，誰欠誰由試算表的公式計算，最多五個人。
// 欄位位置（EXPENSE、REPAY、SETTLE）和 completeExpense_、completeRepayment_ 都在「程式碼.gs」。
// 別的旅行請用「new-trip.gs」。

const PAID = { SHEET: '付款紀錄', FIRST_ROW: 2, DATE: 1, ORDER: 2, NAME: 3, AMOUNT: 4, CURRENCY: 5, PAY: 6 };

const PLAN = { SHEET: '行程', TIMES: '時刻表', YEAR: 2027, WIDTH: 10 };

const LEDGER = {
  FLAG: 26, // 消費紀錄的「有人要多出」
  STOP: 32, // 消費紀錄的「哪一站」
  METHOD: 12, // 還錢紀錄的「怎麼給」
  ITEMS: 13, // 還錢紀錄的「結哪幾筆」
  TYPES: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
  METHODS: ['現金', '銀行轉帳', 'LINE Pay', '街口支付'],
  CURRENCIES: [
    { name: '日圓', unit: '日圓', digits: 0 },
    { name: '台幣', unit: '元', digits: 0 }
  ]
};

function ledgerSetUp_() {}

function ledgerRefresh_() {}

function ledgerMembers_() {
  return settleSheet_()
    .getRange(SETTLE.FIRST_ROW, SETTLE.NAME, MEMBER_COUNT, 1)
    .getValues()
    .map(v => String(v[0]));
}

function ledgerAddMember_(name) {
  const slot = ledgerMembers_().indexOf('');
  if (slot < 0) throw new Error('這一團最多 ' + MEMBER_COUNT + ' 個人，已經滿了。');
  memberCell_(slot).setValue("'" + name);
  SpreadsheetApp.flush();
}

// 名字用在「誰先付」、「誰付」、「誰給」和「給誰」。誰要一起分是照位置打勾的，不用改
function ledgerRenameMember_(slot, old, now) {
  const book = SpreadsheetApp.getActive();
  memberCell_(slot).setValue("'" + now); // 選單的選項是名單，要先改
  [
    [EXPENSE.SHEET, EXPENSE.FIRST_ROW, EXPENSE.PAYER],
    [PAID.SHEET, PAID.FIRST_ROW, PAID.NAME],
    [REPAY.SHEET, REPAY.FIRST_ROW, REPAY.FROM],
    [REPAY.SHEET, REPAY.FIRST_ROW, REPAY.TO]
  ].forEach(([title, firstRow, column]) => {
    const sheet = book.getSheetByName(title);
    sheet
      .getRange(firstRow, column, sheet.getMaxRows() - firstRow + 1, 1)
      .getValues()
      .forEach(([v], i) => {
        if (String(v) === old) sheet.getRange(firstRow + i, column).setValue("'" + now);
      });
  });
  SpreadsheetApp.flush();
}

function memberCell_(slot) {
  return settleSheet_().getRange(SETTLE.FIRST_ROW + slot, SETTLE.NAME);
}

function ledgerOptions_() {
  return { types: LEDGER.TYPES, methods: LEDGER.METHODS, currencies: LEDGER.CURRENCIES };
}

function ledgerRates_() {
  const [[cash], [card]] = settleSheet_().getRange('Q1:Q2').getValues();
  return {
    rates: { 現金: Number(cash) || 0, 刷卡: Number(card) || 0 },
    rateNames: { 現金: '台銀現金賣出', 刷卡: '台銀即期賣出' }
  };
}

function ledgerRate_(x) {
  const book = SpreadsheetApp.getActive();
  const found = findRate_(
    book,
    Utilities.parseDate(x.date, book.getSpreadsheetTimeZone(), 'yyyy/M/d'),
    x.currency === '日圓' && x.pay === '刷卡'
  );
  return found ? found.rate : 0;
}

function ledgerDebts_() {
  return settleSheet_()
    .getRange(SETTLE.FIRST_ROW, SETTLE.FROM, SETTLE.LAST_ROW - SETTLE.FIRST_ROW + 1, 4)
    .getValues()
    .filter(v => v[0] && v[1] && typeof v[2] === 'number')
    .map(v => ({ from: String(v[0]), to: String(v[1]), amounts: { 日圓: Number(v[3]) || 0, 台幣: v[2] } }));
}

function expenseRow_(sheet, x) {
  return lastMatch_(
    sheet,
    EXPENSE.FIRST_ROW,
    EXPENSE.EXTRA + MEMBER_COUNT * 2 - 1,
    x.date,
    [
      [EXPENSE.ITEM, x.item],
      [EXPENSE.TYPE, x.type],
      [EXPENSE.AMOUNT, x.amount],
      [EXPENSE.CURRENCY, x.currency],
      [EXPENSE.PAY, x.pay],
      [EXPENSE.PAYER, x.payer || NOBODY]
    ].concat(extraCells_(x).map((v, i) => [EXPENSE.EXTRA + i, v]))
  );
}

// 每個人兩格：多出多少、哪一種錢
function extraCells_(x) {
  return ledgerMembers_().flatMap(n => (x.extra[n] ? [x.extra[n].amount, x.extra[n].currency] : ['', '']));
}

function ledgerAddExpense_(x) {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(EXPENSE.SHEET);
  const row = emptyRow_(sheet, EXPENSE.FIRST_ROW, [EXPENSE.DATE, EXPENSE.ITEM, EXPENSE.AMOUNT, EXPENSE.PAYER]);
  // 項目前面加單引號，試算表才不會把文字當成公式或日期
  sheet.getRange(row, EXPENSE.DATE, 1, 6).setValues([[x.date, "'" + x.item, x.type, x.amount, x.currency, x.pay]]);
  sheet
    .getRange(row, EXPENSE.PAYER, 1, 1 + MEMBER_COUNT)
    .setValues([[x.payer || NOBODY].concat(ledgerMembers_().map(n => x.share.includes(n)))]);
  sheet.getRange(row, EXPENSE.EXTRA, 1, MEMBER_COUNT * 2).setValues([extraCells_(x)]);
  sheet.getRange(row, LEDGER.FLAG).setValue(x.flag);
  sheet.getRange(row, LEDGER.STOP).setValue(x.stop && "'" + x.stop);
  completeExpense_(book, sheet, row, false, false);
  if (x.paid) addPayment_(x.item, x.paid);
  return row;
}

// ----- 開放訂單 -----

function ledgerOrders_(all) {
  return (all || ledgerExpenses_()).filter(o => (o.payer === EVERYONE || o.flag || Object.keys(o.extra).length) && o.rate);
}

function ledgerExpenses_() {
  const names = ledgerMembers_(),
    book = SpreadsheetApp.getActive();
  const day = d => (isDate_(d) ? Utilities.formatDate(d, book.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '');
  const read = (name, firstRow, width) => {
    const sheet = book.getSheetByName(name);
    return sheet
      .getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, width)
      .getValues()
      .map((v, i) => ({ row: firstRow + i, at: c => v[c - 1] }));
  };
  const payments = read(PAID.SHEET, PAID.FIRST_ROW, PAID.PAY)
    .filter(r => r.at(PAID.AMOUNT) > 0 && names.includes(String(r.at(PAID.NAME))))
    .map(r => ({
      row: r.row,
      order: String(r.at(PAID.ORDER)),
      date: day(r.at(PAID.DATE)),
      name: String(r.at(PAID.NAME)),
      amount: r.at(PAID.AMOUNT),
      currency: r.at(PAID.CURRENCY),
      pay: r.at(PAID.PAY)
    }));
  return read(EXPENSE.SHEET, EXPENSE.FIRST_ROW, LEDGER.STOP)
    .filter(r => typeof r.at(EXPENSE.AMOUNT) === 'number' && r.at(EXPENSE.AMOUNT) > 0)
    .map(r => {
      const item = String(r.at(EXPENSE.ITEM)),
        payer = String(r.at(EXPENSE.PAYER));
      const extra = names
        .map((n, i) => [n, { amount: r.at(EXPENSE.EXTRA + i * 2), currency: r.at(EXPENSE.EXTRA + i * 2 + 1) }])
        .filter(([, e]) => e.amount > 0 && e.currency);
      return {
        row: r.row,
        date: day(r.at(EXPENSE.DATE)),
        item: item,
        type: r.at(EXPENSE.TYPE),
        amount: r.at(EXPENSE.AMOUNT),
        currency: r.at(EXPENSE.CURRENCY),
        pay: r.at(EXPENSE.PAY),
        rate: Number(r.at(EXPENSE.RATE)) || 0,
        payer: payer,
        share: names.filter((n, i) => n && r.at(EXPENSE.MEMBER + i) === true),
        extra: Object.fromEntries(extra),
        flag: r.at(LEDGER.FLAG) === true,
        stop: String(r.at(LEDGER.STOP)),
        payments: payer === EVERYONE ? payments.filter(p => p.order === item).map(({ order, ...p }) => p) : []
      };
    });
}

function addPayment_(item, p) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(PAID.SHEET);
  const row = emptyRow_(sheet, PAID.FIRST_ROW, [PAID.ORDER, PAID.NAME, PAID.AMOUNT]);
  sheet.getRange(row, PAID.DATE, 1, PAID.PAY).setValues([[p.date, "'" + item, p.name, p.amount, p.currency, p.pay]]);
}

function ledgerAddPayment_(o, p) {
  addPayment_(o.item, p);
}

function ledgerRemovePayment_(o, p) {
  SpreadsheetApp.getActive().getSheetByName(PAID.SHEET).getRange(p.row, PAID.DATE, 1, PAID.PAY).clearContent();
}

function ledgerSetExtra_(o, name, extra, flag) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(EXPENSE.SHEET);
  if (name)
    sheet
      .getRange(o.row, EXPENSE.EXTRA + ledgerMembers_().indexOf(name) * 2, 1, 2)
      .setValues([extra ? [extra.amount, extra.currency] : ['', '']]);
  sheet.getRange(o.row, LEDGER.FLAG).setValue(flag);
}

function ledgerSetStop_(o, stop) {
  SpreadsheetApp.getActive()
    .getSheetByName(EXPENSE.SHEET)
    .getRange(o.row, LEDGER.STOP)
    .setValue(stop && "'" + stop);
}

function ledgerRemoveOrder_(o) {
  o.payments.forEach(p => ledgerRemovePayment_(o, p));
  clearExpense_(SpreadsheetApp.getActive().getSheetByName(EXPENSE.SHEET), o.row);
}

// 直接在試算表改的時候（由「程式碼.gs」的 handleExpenseEdit_ 呼叫）：付款填了金額就帶入今天的日期
function editPayment_(e) {
  const r = e.range;
  if (!touches_(r, PAID.AMOUNT)) return;
  for (let row = Math.max(PAID.FIRST_ROW, r.getRow()); row <= r.getLastRow(); row++) {
    const date = r.getSheet().getRange(row, PAID.DATE);
    if (r.getSheet().getRange(row, PAID.AMOUNT).getValue() !== '' && date.getValue() === '') date.setValue(today_(e.source));
  }
}

// 改大家認領的項目名稱時，把付款紀錄的訂單名稱一起改掉
function renameOrder_(e) {
  const r = e.range;
  if (!isOnlyColumn_(r, EXPENSE.ITEM) || r.getNumRows() !== 1 || !e.oldValue || !e.value) return;
  if (r.getSheet().getRange(r.getRow(), EXPENSE.PAYER).getValue() !== EVERYONE) return;
  replaceInPayments_(e.source, PAID.ORDER, e.oldValue, e.value);
}

function replaceInPayments_(book, column, old, now) {
  const sheet = book.getSheetByName(PAID.SHEET);
  const range = sheet.getRange(PAID.FIRST_ROW, column, sheet.getMaxRows() - PAID.FIRST_ROW + 1, 1);
  range.setValues(range.getValues().map(([v]) => [String(v) === old ? "'" + now : v === '' ? '' : "'" + v]));
}

function ledgerRemoveExpense_(x) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(EXPENSE.SHEET);
  clearExpense_(sheet, expenseRow_(sheet, x));
}

function clearExpense_(sheet, row) {
  sheet.getRange(row, EXPENSE.DATE, 1, EXPENSE.RATE).clearContent();
  sheet.getRange(row, EXPENSE.RATE).clearNote();
  sheet.getRange(row, EXPENSE.PAYER).clearContent();
  sheet.getRange(row, EXPENSE.MEMBER, 1, MEMBER_COUNT).setValues([new Array(MEMBER_COUNT).fill(false)]);
  sheet.getRange(row, EXPENSE.EXTRA, 1, MEMBER_COUNT * 2).clearContent();
  sheet.getRange(row, LEDGER.FLAG).setValue(false);
  sheet.getRange(row, EXPENSE.PROOF - 1, 1, 2).clearContent(); // 備註和證據
  sheet.getRange(row, LEDGER.STOP).clearContent();
}

function ledgerAddRepayment_(x) {
  const sheet = settleSheet_();
  const row = emptyRow_(sheet, REPAY.FIRST_ROW, [REPAY.DATE, REPAY.FROM, REPAY.TO, REPAY.AMOUNT]);
  sheet.getRange(row, REPAY.DATE, 1, 5).setValues([[x.date, x.from, x.to, x.amount, x.currency]]);
  sheet.getRange(row, LEDGER.METHOD).setValue("'" + x.method);
  if (x.items && x.items.length) sheet.getRange(row, LEDGER.ITEMS).setValue("'" + itemsText_(x.items));
  if (x.settles && x.settles.amounts['日圓'] > 0) {
    sheet
      .getRange(row, REPAY.RATE)
      .setValue(x.settles.amounts['台幣'] / x.settles.amounts['日圓'])
      .setNote('結算用的匯率（每一筆消費匯率的平均）');
  } else if (x.rate) {
    sheet.getRange(row, REPAY.RATE).setValue(x.rate).setNote('結清的那幾筆消費的匯率');
  } else {
    completeRepayment_(SpreadsheetApp.getActive(), sheet, row, false);
  }
  SpreadsheetApp.flush(); // 讓公式先算好，通知裡的欠款才會是新的
}

function ledgerRemoveRepayment_(x) {
  const sheet = settleSheet_();
  const row = lastMatch_(sheet, REPAY.FIRST_ROW, LEDGER.ITEMS, x.date, [
    [REPAY.FROM, x.from],
    [REPAY.TO, x.to],
    [REPAY.AMOUNT, x.amount],
    [REPAY.CURRENCY, x.currency],
    [LEDGER.ITEMS, itemsText_(x.items)]
  ]);
  sheet.getRange(row, REPAY.DATE, 1, REPAY.RATE).clearContent();
  sheet.getRange(row, REPAY.RATE).clearNote();
  sheet.getRange(row, LEDGER.METHOD, 1, 2).clearContent(); // 怎麼給和結哪幾筆
}

function ledgerRepayments_() {
  const sheet = settleSheet_(),
    zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return sheet
    .getRange(REPAY.FIRST_ROW, 1, sheet.getMaxRows() - REPAY.FIRST_ROW + 1, LEDGER.ITEMS)
    .getValues()
    .filter(v => typeof v[REPAY.AMOUNT - 1] === 'number' && v[REPAY.AMOUNT - 1] > 0)
    .map(v => ({
      date: isDate_(v[REPAY.DATE - 1]) ? Utilities.formatDate(v[REPAY.DATE - 1], zone, 'yyyy-MM-dd') : '',
      from: String(v[REPAY.FROM - 1]),
      to: String(v[REPAY.TO - 1]),
      amount: v[REPAY.AMOUNT - 1],
      currency: v[REPAY.CURRENCY - 1],
      method: String(v[LEDGER.METHOD - 1]),
      items: readItems_(v[LEDGER.ITEMS - 1])
    }));
}

// ----- 每天的行程 -----

// 讀「行程」分頁，一天一個區塊。飯店是 home，車站和停車場是 via（路過，不用打勾也不用填花費），其他是 stop。
// 車票寫在搭車那一列的備註，例如「御堂筋線, 2號月台, 箕面萱野方面, OsakaMetro, 190円」
function ledgerPlan_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(PLAN.SHEET),
    days = [];
  if (!sheet) return [];
  const range = sheet.getRange(1, 1, sheet.getLastRow(), PLAN.WIDTH),
    links = range.getRichTextValues();
  const rows = range.getDisplayValues().map((v, i) => ({
    time: v[0],
    label: v[1].trim(),
    stay: v[2],
    way: v[3],
    hours: v[4],
    minutes: v[5],
    info: link_(v[6], links[i][6]),
    map: link_(v[7], links[i][7]),
    note: v[8].trim(),
    rain: v[9].trim()
  }));
  const bare = name => name.replace(/（[^（]*）$/, ''),
    hotels = rows.filter(r => r.stay === '逗留至該天結束').map(r => bare(r.label));
  const place = /^(.+) \((?:[^)]*(?:站|場))\)$/;
  rows.forEach((r, i) => {
    const day = /^第\d+天 \((\d{2})\/(\d{2})/.exec(r.time);
    if (day) return days.push({ date: PLAN.YEAR + '-' + day[1] + '-' + day[2], steps: [] });
    if (!days.length || !r.label || r.label === '地點') return;
    const at = place.exec(r.label),
      next = place.exec((rows[i + 1] || {}).label || '');
    const step = {
      time: clock_(r.time),
      label: r.label,
      name: at ? at[1] : r.label,
      kind: hotels.includes(bare(r.label)) ? 'home' : at ? 'via' : 'stop',
      stay: parseFloat(r.stay) || 0,
      end: r.stay === '逗留至該天結束',
      way: r.way,
      min: r.hours || r.minutes ? (Number(r.hours) || 0) * 60 + (Number(r.minutes) || 0) : null,
      note: r.note,
      rain: r.rain,
      map: r.map,
      info: r.info
    };
    if (/休息/.test(r.label)) step.rest = true; // 趕時間的時候可以縮短
    if (/^(地鐵|電車|公車)/.test(r.way) && next) step.to = next[1];
    days[days.length - 1].steps.push(step);
  });
  return days;
}

// 格子裡的網址：直接寫出來的，或是文字上的連結
function link_(text, rich) {
  return /^https:/.test(text) ? text : (rich && rich.getLinkUrl()) || '';
}

// 讀看不到的「時刻表」分頁：那一天每一段車的所有班次。times 是「9:03 07 10|10:00 04」，過了半夜寫 24 點
function ledgerRides_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(PLAN.TIMES);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 7)
    .getDisplayValues()
    .filter(v => v[0] && v[6])
    .map(v => ({ date: v[0], from: v[1], to: v[2], line: v[3], type: v[4], min: Number(v[5]) || 0, times: v[6] }));
}

// 「下午 05:27」變成「17:27」
function clock_(text) {
  const m = /^(上午|下午) (\d{1,2}):(\d{2})$/.exec(text.trim());
  return m ? String((Number(m[2]) % 12) + (m[1] === '下午' ? 12 : 0)).padStart(2, '0') + ':' + m[3] : '';
}

function settleSheet_() {
  return SpreadsheetApp.getActive().getSheetByName(SETTLE.SHEET);
}

function emptyRow_(sheet, firstRow, columns) {
  const rows = sheet.getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, Math.max(...columns)).getValues();
  const index = rows.findIndex(v => columns.every(c => v[c - 1] === ''));
  if (index < 0) throw new Error('試算表的列用完了，請跟管理試算表的人說。');
  return firstRow + index;
}

function lastMatch_(sheet, firstRow, width, day, conditions) {
  const rows = sheet.getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, width).getValues();
  const same = (value, want) => (typeof want === 'number' ? Math.abs(value - want) < 0.01 : String(value) === want);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (sameDay_(rows[i][0], day) && conditions.every(([c, want]) => same(rows[i][c - 1], want))) return firstRow + i;
  }
  throw new Error('找不到這一筆，可能已經有人在試算表改過了。');
}
