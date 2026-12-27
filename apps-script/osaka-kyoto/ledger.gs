// ===== 帳本：大阪京都 =====
// 這份試算表比網站早做好，帳存在「消費紀錄」、「付款紀錄」和「分帳」三個分頁，誰欠誰由試算表的公式計算，最多五個人。
// 欄位位置（EXPENSE、REPAY、SETTLE）和 completeExpense_、completeRepayment_ 都在「程式碼.gs」。
// 別的旅行請用「new-trip/ledger.gs」。

const PAID = { SHEET: '付款紀錄', FIRST_ROW: 2, DATE: 1, ORDER: 2, NAME: 3, AMOUNT: 4, CURRENCY: 5, PAY: 6 };

const LEDGER = {
  FLAG: 26, // 消費紀錄的「有人要多出」
  METHOD: 12, // 還錢紀錄的「怎麼給」
  NOBODY: '當場結清',
  TYPES: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
  METHODS: ['現金', '銀行轉帳', 'LINE Pay', '街口支付'],
  CURRENCIES: [{ name: '日圓', unit: '日圓', digits: 0 }, { name: '台幣', unit: '元', digits: 0 }]
};

function ledgerSetUp_() {}

function ledgerRefresh_() {}

function ledgerMembers_() {
  return settleSheet_().getRange(SETTLE.FIRST_ROW, SETTLE.NAME, MEMBER_COUNT, 1).getValues().map(v => String(v[0]));
}

function ledgerOptions_() {
  return { types: LEDGER.TYPES, methods: LEDGER.METHODS, currencies: LEDGER.CURRENCIES };
}

function ledgerRates_() {
  const [[cash], [card]] = settleSheet_().getRange('Q1:Q2').getValues();
  return { rates: { '現金': Number(cash) || 0, '刷卡': Number(card) || 0 }, rateNames: { '現金': '台銀現金賣出', '刷卡': '台銀即期賣出' } };
}

function ledgerRate_(x) {
  const book = SpreadsheetApp.getActive();
  const found = findRate_(book, Utilities.parseDate(x.date, book.getSpreadsheetTimeZone(), 'yyyy/M/d'), x.currency === '日圓' && x.pay === '刷卡');
  return found ? found.rate : 0;
}

function ledgerDebts_() {
  return settleSheet_().getRange(SETTLE.FIRST_ROW, SETTLE.FROM, SETTLE.LAST_ROW - SETTLE.FIRST_ROW + 1, 4).getValues()
    .filter(v => v[0] && v[1] && typeof v[2] === 'number')
    .map(v => ({ from: String(v[0]), to: String(v[1]), amounts: { '日圓': Number(v[3]) || 0, '台幣': v[2] } }));
}

function expenseRow_(sheet, x) {
  return lastMatch_(sheet, EXPENSE.FIRST_ROW, EXPENSE.EXTRA + MEMBER_COUNT * 2 - 1, x.date, [
    [EXPENSE.ITEM, x.item], [EXPENSE.TYPE, x.type], [EXPENSE.AMOUNT, x.amount],
    [EXPENSE.CURRENCY, x.currency], [EXPENSE.PAY, x.pay], [EXPENSE.PAYER, x.payer || LEDGER.NOBODY]]
    .concat(extraCells_(x).map((v, i) => [EXPENSE.EXTRA + i, v])));
}

// 每個人兩格：多出多少、哪一種錢
function extraCells_(x) {
  return ledgerMembers_().flatMap(n => x.extra[n] ? [x.extra[n].amount, x.extra[n].currency] : ['', '']);
}

function ledgerAddExpense_(x) {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(EXPENSE.SHEET);
  const row = emptyRow_(sheet, EXPENSE.FIRST_ROW, [EXPENSE.DATE, EXPENSE.ITEM, EXPENSE.AMOUNT, EXPENSE.PAYER]);
  // 項目前面加單引號，試算表才不會把文字當成公式或日期
  sheet.getRange(row, EXPENSE.DATE, 1, 6).setValues([[x.date, "'" + x.item, x.type, x.amount, x.currency, x.pay]]);
  sheet.getRange(row, EXPENSE.PAYER, 1, 1 + MEMBER_COUNT).setValues([[x.payer || LEDGER.NOBODY].concat(ledgerMembers_().map(n => x.share.includes(n)))]);
  sheet.getRange(row, EXPENSE.EXTRA, 1, MEMBER_COUNT * 2).setValues([extraCells_(x)]);
  sheet.getRange(row, LEDGER.FLAG).setValue(x.flag);
  completeExpense_(book, sheet, row, false, false);
  if (x.paid) addPayment_(x.item, x.paid);
  return row;
}

// ----- 開放訂單 -----

function ledgerOrders_(all) {
  return (all || ledgerExpenses_()).filter(o => (o.payer === EVERYONE || o.flag || Object.keys(o.extra).length) && o.rate);
}

function ledgerExpenses_() {
  const names = ledgerMembers_(), book = SpreadsheetApp.getActive();
  const day = d => isDate_(d) ? Utilities.formatDate(d, book.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';
  const read = (name, firstRow, width) => {
    const sheet = book.getSheetByName(name);
    return sheet.getRange(firstRow, 1, sheet.getMaxRows() - firstRow + 1, width).getValues().map((v, i) => ({ row: firstRow + i, at: c => v[c - 1] }));
  };
  const payments = read(PAID.SHEET, PAID.FIRST_ROW, PAID.PAY).filter(r => r.at(PAID.AMOUNT) > 0 && names.includes(String(r.at(PAID.NAME)))).map(r => ({
    row: r.row, order: String(r.at(PAID.ORDER)), date: day(r.at(PAID.DATE)), name: String(r.at(PAID.NAME)), amount: r.at(PAID.AMOUNT), currency: r.at(PAID.CURRENCY), pay: r.at(PAID.PAY) }));
  return read(EXPENSE.SHEET, EXPENSE.FIRST_ROW, LEDGER.FLAG).filter(r => typeof r.at(EXPENSE.AMOUNT) === 'number' && r.at(EXPENSE.AMOUNT) > 0).map(r => {
    const item = String(r.at(EXPENSE.ITEM)), payer = String(r.at(EXPENSE.PAYER));
    const extra = names.map((n, i) => [n, { amount: r.at(EXPENSE.EXTRA + i * 2), currency: r.at(EXPENSE.EXTRA + i * 2 + 1) }]).filter(([, e]) => e.amount > 0 && e.currency);
    return {
      row: r.row, date: day(r.at(EXPENSE.DATE)), item: item, type: r.at(EXPENSE.TYPE), amount: r.at(EXPENSE.AMOUNT), currency: r.at(EXPENSE.CURRENCY),
      pay: r.at(EXPENSE.PAY), rate: Number(r.at(EXPENSE.RATE)) || 0, payer: payer, share: names.filter((n, i) => n && r.at(EXPENSE.MEMBER + i) === true),
      extra: Object.fromEntries(extra), flag: r.at(LEDGER.FLAG) === true,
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
  if (name) sheet.getRange(o.row, EXPENSE.EXTRA + ledgerMembers_().indexOf(name) * 2, 1, 2).setValues([extra ? [extra.amount, extra.currency] : ['', '']]);
  sheet.getRange(o.row, LEDGER.FLAG).setValue(flag);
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
}

function ledgerAddRepayment_(x) {
  const sheet = settleSheet_();
  const row = emptyRow_(sheet, REPAY.FIRST_ROW, [REPAY.DATE, REPAY.FROM, REPAY.TO, REPAY.AMOUNT]);
  sheet.getRange(row, REPAY.DATE, 1, 5).setValues([[x.date, x.from, x.to, x.amount, x.currency]]);
  sheet.getRange(row, LEDGER.METHOD).setValue("'" + x.method);
  if (x.settles && x.settles.amounts['日圓'] > 0) {
    sheet.getRange(row, REPAY.RATE).setValue(x.settles.amounts['台幣'] / x.settles.amounts['日圓']).setNote('結算用的匯率（每一筆消費匯率的平均）');
  } else {
    completeRepayment_(SpreadsheetApp.getActive(), sheet, row, false);
  }
  SpreadsheetApp.flush(); // 讓公式先算好，通知裡的欠款才會是新的
}

function ledgerRemoveRepayment_(x) {
  const sheet = settleSheet_();
  const row = lastMatch_(sheet, REPAY.FIRST_ROW, REPAY.RATE, x.date, [
    [REPAY.FROM, x.from], [REPAY.TO, x.to], [REPAY.AMOUNT, x.amount], [REPAY.CURRENCY, x.currency]]);
  sheet.getRange(row, REPAY.DATE, 1, REPAY.RATE).clearContent();
  sheet.getRange(row, REPAY.RATE).clearNote();
  sheet.getRange(row, LEDGER.METHOD).clearContent();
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
  const same = (value, want) => typeof want === 'number' ? Math.abs(value - want) < 0.01 : String(value) === want;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (sameDay_(rows[i][0], day) && conditions.every(([c, want]) => same(rows[i][c - 1], want))) return firstRow + i;
  }
  throw new Error('找不到這一筆，可能已經有人在試算表改過了。');
}
