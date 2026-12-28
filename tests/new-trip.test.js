// 用假的試算表測「新的旅行」的帳本。執行：node tests/new-trip.test.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '../apps-script', f), 'utf8');

function fakeGoogle(bankRows) {
  const books = { sheets: [], props: {}, cache: {}, fetched: [] };
  const day = d => d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  const store = v => { // 試算表會把像日期的文字變成日期，單引號開頭的保持文字
    if (typeof v !== 'string') return v;
    if (v.startsWith("'")) return v.slice(1);
    if (v.startsWith('=')) throw new Error('寫入了公式：' + v);
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(v);
    return m ? new Date(m[1], m[2] - 1, m[3]) : v;
  };
  class Range {
    constructor(sheet, r, c, h = 1, w = 1) { Object.assign(this, { sheet, r, c, h, w }); if (r < 1 || c < 1 || h < 1 || w < 1) throw new Error('範圍錯誤'); }
    getValues() { return Array.from({ length: this.h }, (_, i) => Array.from({ length: this.w }, (_, j) => (this.sheet.data[this.r - 1 + i] || [])[this.c - 1 + j] ?? '')); }
    getValue() { return this.getValues()[0][0]; }
    getDisplayValues() { return this.getValues().map(r => r.map(String)); }
    setValues(v) { assert.equal(v.length, this.h); v.forEach((row, i) => { assert.equal(row.length, this.w); row.forEach((x, j) => this.put(i, j, store(x))); }); return this; }
    setValue(v) { return this.setValues([[v]]); }
    setFormula() { this.put(0, 0, 0.2); return this; }
    put(i, j, v) { const y = this.r - 1 + i; assert(y < this.sheet.max, '超過最後一列'); while (this.sheet.data.length <= y) this.sheet.data.push([]); this.sheet.data[y][this.c - 1 + j] = v; }
    clearContent() { for (let i = 0; i < this.h; i++) for (let j = 0; j < this.w; j++) if (this.sheet.data[this.r - 1 + i]) this.sheet.data[this.r - 1 + i][this.c - 1 + j] = ''; return this; }
    getSheet() { return this.sheet; } getRow() { return this.r; } getColumn() { return this.c; }
  }
  ['setFontWeight', 'setBackground', 'setFontColor', 'setDataValidation', 'setNote'].forEach(f => { Range.prototype[f] = function () { return this; }; });
  class Sheet {
    constructor(name) { this.name = name; this.data = []; this.max = 1000; }
    getName() { return this.name; }
    getRange(r, c, h, w) { return typeof r === 'string' ? new Range(this, 2, r.charCodeAt(0) - 64, 999, 1) : new Range(this, r, c, h, w); }
    filled() { return this.data.map((r, i) => r.some(v => v !== '' && v !== undefined) ? i + 1 : 0); }
    getLastRow() { return Math.max(0, ...this.filled()); }
    getLastColumn() { return Math.max(1, ...this.data.map(r => r.reduce((m, v, i) => v !== '' && v !== undefined ? i + 1 : m, 0))); }
    getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), this.getLastColumn()); }
    getMaxRows() { return this.max; } insertRowsAfter(_, n) { this.max += n; } insertRowAfter() { this.max++; }
    deleteRow(n) { this.data.splice(n - 1, 1); this.max--; }
    setFrozenRows() {} hideSheet() { this.hidden = true; } setColumnWidth() { return this; }
  }
  const book = {
    getName: () => '測試旅行', getSpreadsheetTimeZone: () => 'Asia/Taipei', getNumSheets: () => books.sheets.length,
    getSheetByName: n => books.sheets.find(s => s.name === n) || null, insertSheet: n => { const s = new Sheet(n); books.sheets.push(s); return s; }
  };
  const rule = new Proxy({}, { get: (_, k) => k === 'build' ? () => ({}) : () => rule });
  const bytes = b => Array.from(b, x => x > 127 ? x - 256 : x), buffer = a => Buffer.from(a.map(x => x & 255));
  const api = {
    console: { log() {}, error() {} },
    SpreadsheetApp: { getActive: () => book, flush() {}, newDataValidation: () => rule },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => books.props[k] ?? null, setProperty: (k, v) => { books.props[k] = v; }, setProperties: o => Object.assign(books.props, o), getProperties: () => ({ ...books.props }), deleteProperty: k => { delete books.props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => books.cache[k] ?? null, put: (k, v) => { books.cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
    UrlFetchApp: { getRequest() {}, fetch: u => { books.fetched.push(u); if (u.endsWith('templates/new-trip.json')) return { getContentText: () => fs.readFileSync(path.join(__dirname, '../templates/new-trip.json'), 'utf8') }; if (!bankRows) throw new Error('連不上'); return { getContentText: () => JSON.stringify({ data: bankRows }) }; }, fetchAll: rs => rs.map(r => { books.fetched.push(r.url); return { getResponseCode: () => 201 }; }) },
    Utilities: {
      DigestAlgorithm: {}, getUuid: () => crypto.randomUUID(), formatDate: (d, _, f) => f === 'yyyy-MM-dd' ? day(d).split('/').map(n => n.padStart(2, '0')).join('-') : day(d), newBlob: t => ({ getBytes: () => bytes(Buffer.from(t)) }),
      computeDigest: (_, b) => bytes(crypto.createHash('sha256').update(buffer(b)).digest()), computeHmacSha256Signature: (v, k) => bytes(crypto.createHmac('sha256', buffer(k)).update(buffer(v)).digest()),
      base64EncodeWebSafe: b => buffer(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'), base64DecodeWebSafe: t => bytes(Buffer.from(t, 'base64url'))
    }
  };
  const context = vm.createContext(api);
  vm.runInContext(['shared/website.gs', 'shared/push.gs', 'new-trip/ledger.gs'].map(read).join('\n') + '\n;this.X = { onEdit, bankRate_, NEED: [[BOOK.SETTING, Object.values(BOOK.LISTS)], [BOOK.EXPENSE, EXPENSE_HEADERS], [BOOK.PAID, PAID_HEADERS], [BOOK.REPAY, REPAY_HEADERS], [BOOK.PLAN, PLAN_HEADERS]] };', context);
  context.setUpWebsite();
  const key = books.props.website_key;
  let id = 0;
  const post = (name, ...args) => { const r = context.doPost({ postData: { contents: JSON.stringify({ key, name, args }) } }); if (r.error) throw new Error(r.error); return r.value; };
  return {
    books, book, context, post, key, sheet: n => book.getSheetByName(n),
    set(r, c, v) { const s = book.getSheetByName('分帳設定'), range = s.getRange(r, c), oldValue = range.getValue(); range.setValue(v); context.X.onEdit({ range, oldValue, value: v }); },
    spend: x => post('webSaveExpense', 'e' + ++id, { type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '晚餐', ...x }),
    give: x => post('webSaveRepayment', 'r' + ++id, { method: '現金', date: '2027-02-21', currency: '日圓', by: x.from, ...x }),
    ungive: x => post('webUndoRepayment', 'v' + ++id, { by: x.from, ...x })
  };
}
const bank = [{ date: '2027-02-19', cash_sell: 0.2, spot_sell: 0.198 }];
const tw = amount => ({ amount, currency: '台幣' }), jp = amount => ({ amount, currency: '日圓' });
// 丁多出 5,000 日圓（1,000 元），戊多出 2,500 元
const fakeMixed = () => { const g = fakeGoogle(bank), all = [...'甲乙丙丁戊']; all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n)); return g.spend({ amount: 32000, currency: '台幣', payer: '甲', share: all, extra: { 丁: jp(5000), 戊: tw(2500) }, item: '飯店' }); };
const near = (a, b) => assert(Math.abs(a - b) < 0.01, a + ' 應該是 ' + b);
const test = (name, work) => { work(); console.log('通過：' + name); };

test('空白試算表會建好六個分頁，重複執行不會再建', () => {
  const g = fakeGoogle(bank);
  assert.deepEqual(g.books.sheets.map(s => s.name), ['分帳設定', '分帳消費', '分帳付款', '分帳還錢', '分帳行程', '時刻表', '分帳結果']);
  g.context.setUpWebsite(); // 再執行一次不會重複建立，通行碼也不變
  assert.equal(g.books.sheets.length, 7); assert.equal(g.books.props.website_key, g.key);
  const s = g.post('webLoad');
  assert.deepEqual([...s.names], ['小明', '小華']); assert.equal(s.currencies[0].name, '日圓'); assert.equal(s.rates['現金'], 0.2); assert.equal(s.rates['刷卡'], 0.198); assert(s.pushKey);
});

test('範本裡有程式會用到的每一個欄位，選單都找得到內容', () => {
  const t = JSON.parse(fs.readFileSync(path.join(__dirname, '../templates/new-trip.json'), 'utf8')), g = fakeGoogle(bank);
  const names = n => t.sheets.find(s => s.name === n).columns.map(c => c.name);
  g.context.X.NEED.forEach(([sheet, columns]) => columns.forEach(c => assert(names(sheet).includes(c), sheet + ' 少了 ' + c)));
  t.sheets.flatMap(s => s.columns).flatMap(c => [c, ...(c.rows || [])]).map(x => x && x.choices).filter(Boolean)
    .forEach(c => assert(typeof c === 'string' ? t.lists[c] : names(c.sheet).includes(c.column), JSON.stringify(c)));
  const count = g.books.fetched.filter(u => u.includes('templates/')).length; g.context.setUpWebsite();
  assert.equal(count, 1); assert.equal(g.books.fetched.filter(u => u.includes('templates/')).length, 1); // 分頁都在就不用再讀
  const s = g.sheet('分帳消費'), at = h => s.data[0].indexOf(h) + 1;
  s.getRange(2, at('備註')).setValue('只寫了備註'); g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'] });
  assert.equal(s.getRange(3, at('金額')).getValue(), 100); // 不會寫到有備註的那一列
});

test('八個人記帳、部分還錢、還清、取消', () => {
  const g = fakeGoogle(bank), all = [...'甲乙丙丁戊己庚辛'];
  all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
  let r = g.spend({ amount: 8000, payer: '甲', share: all });
  assert.equal(r.each, 1000); assert.equal(r.state.debts.length, 7); near(r.state.debts[0].amounts['日圓'], 1000); near(r.state.debts[0].amounts['台幣'], 200);
  r = g.give({ from: '乙', to: '甲', amount: 400, by: '乙' });
  assert.equal(r.notice, 'none'); near(r.state.debts.find(d => d.from === '乙').amounts['日圓'], 600);
  g.spend({ amount: 1000, currency: '台幣', pay: '刷卡', payer: '乙', share: ['乙', '丙'], item: '門票' });
  const owe = g.post('webLoad').debts.find(d => d.from === '丙');
  r = g.give({ from: '丙', to: owe.to, amount: Math.round(owe.amounts['日圓']), method: '銀行轉帳', by: '丙' });
  assert.equal(r.notice, 'none'); assert(!r.state.debts.some(d => d.from === '丙' && d.to === owe.to));
  const before = JSON.stringify(g.post('webLoad').debts), x = { amount: 55.5, currency: '台幣', payer: '', share: ['甲', '丁'], item: '=1+1' };
  g.spend(x); assert.equal(JSON.stringify(g.post('webLoad').debts), before); // 當場結清不影響欠款
  assert.equal(g.sheet('分帳消費').data[3][1], '=1+1');
  g.post('webUndoExpense', 'u1', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x });
  assert.equal(g.sheet('分帳消費').getLastRow(), 3);
});

test('說好多出一點的人先多出，剩下的平分', () => {
  const g = fakeGoogle(bank), all = [...'甲乙丙丁戊'], x = { amount: 32000, currency: '台幣', payer: '甲', share: all, extra: { 丁: tw(3000) }, item: '飯店' };
  all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
  const owe = (s, n, c = '台幣') => s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts[c], 0);
  let r = g.spend(x);
  assert.equal(r.each, 5800); near(owe(r.state, '丁'), 8800); near(owe(r.state, '乙'), 5800); near(owe(r.state, '丁', '日圓'), 44000);
  g.set(5, 1, '小丁'); near(owe(g.post('webLoad'), '小丁'), 8800); // 改名字也會跟著改
  g.set(5, 1, '丁');
  g.post('webUndoExpense', 'u2', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x }); assert.equal(g.post('webLoad').debts.length, 0);
  r = g.spend({ ...x, extra: { 丁: tw(3000), 丙: tw(1000) } }); assert.equal(r.each, 5600); near(owe(r.state, '丙'), 6600); near(owe(r.state, '丁'), 8600);
  assert.equal(g.sheet('分帳消費').getRange(2, g.sheet('分帳消費').data[0].indexOf('誰多出多少') + 1).getValue(), '丙 1000 台幣、丁 3000 台幣');
  r = g.spend({ ...x, payer: '丁' }); near(owe(r.state, '乙'), 11400); // 多出的人自己先付
  assert.throws(() => g.spend({ ...x, extra: { 丁: tw(32001) } }), /超過總金額/);
  assert.throws(() => g.spend({ ...x, share: ['甲', '乙'] }), /名單裡/);
  assert.throws(() => g.spend({ ...x, extra: { 丁: 3000 } }), /太舊/); assert.throws(() => g.spend({ ...x, extra: { 丁: { amount: 1, currency: '披索' } } }), /對不上/);
  r = fakeMixed(); assert.equal(r.each, 5700); near(owe(r.state, '丁'), 6700); near(owe(r.state, '戊'), 8200); near(owe(r.state, '乙', '日圓'), 28500); assert.throws(() => g.spend({ ...x, extra: { 丁: tw(-5) } }), /大於 0/);
  const s = g.sheet('分帳消費'), at = h => s.data[0].indexOf(h) + 1;
  s.getRange(2, at('誰多出多少')).setValue('丁三千'); g.post('webLoad');
  assert(g.sheet('分帳結果').data.flat().some(v => String(v).includes('分帳消費 第 2 列')));
});

test('開放訂單：各自認領付款和多出，都好了才分攤', () => {
  const g = fakeGoogle(bank), all = [...'甲乙丙丁戊'];
  all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
  let n = 0; const go = (name, ...a) => g.post(name, 'o' + ++n, ...a);
  const x = { amount: 30000, share: all, item: '飯店', open: true, by: '甲', paid: jp(20000), flag: true };
  let r = g.spend(x), o = r.state.orders[0];
  const ref = { row: o.row, item: o.item, date: o.date, amount: o.amount }, pay = (name, amount, c = '日圓') => ({ name, amount, currency: c, pay: '現金', date: '2027-02-22' });
  assert(r.open); assert.equal(o.left, 10000); assert(o.open && o.flag); assert.equal(r.state.debts.length, 0); assert.equal(o.payer, '大家認領');
  assert(g.sheet('分帳結果').data.flat().some(v => String(v).includes('飯店（還差 10,000 日圓，多出待認領）')));
  assert.throws(() => g.spend(x), /已經有一筆/);
  assert.throws(() => go('webClaimPayment', ref, pay('乙', 10010)), /超過還差/);
  r = go('webClaimPayment', ref, pay('乙', 4000)); assert.equal(r.state.orders[0].left, 6000);
  r = go('webClaimPayment', ref, pay('乙', 1200, '台幣')); assert.equal(r.state.orders[0].left, 0); assert(r.state.orders[0].open); assert.equal(r.state.debts.length, 0);
  assert.throws(() => go('webClaimPayment', ref, pay('丙', 1)), /付完/);
  assert.throws(() => go('webRemoveOrder', ref, '甲'), /別人認領/);
  r = go('webClaimExtra', ref, { name: '丁', ...jp(3000), more: true }); assert(r.state.orders[0].open);
  assert.throws(() => go('webDropExtra', ref, '乙'), /只有甲/); r = go('webDropExtra', ref, '甲'); assert(!r.state.orders[0].open);
  // 甲付 20,000、乙付 10,000，丁分擔 8,400，其他人 5,400
  const net = (s, who) => s.debts.reduce((t, d) => t + (d.to === who ? 1 : d.from === who ? -1 : 0) * d.amounts['日圓'], 0);
  near(net(r.state, '甲'), 14600); near(net(r.state, '乙'), 4600); near(net(r.state, '丁'), -8400); near(net(r.state, '戊'), -5400);
  assert.throws(() => go('webClaimExtra', ref, { name: '丙', ...jp(1) }), /沒有人要多出/);
  r = go('webUndoExtra', ref, '丁'); assert(r.state.orders[0].open); assert.equal(r.state.debts.length, 0); go('webDropExtra', ref, '甲');
  o = g.post('webLoad').orders[0]; r = go('webUndoPayment', ref, o.payments.find(p => p.amount === 4000)); assert.equal(r.state.orders[0].left, 4000); assert.equal(r.state.debts.length, 0);
  const s = g.sheet('分帳消費'); s.getRange(ref.row, 2).setValue('旅館'); g.context.X.onEdit({ range: s.getRange(ref.row, 2), oldValue: '飯店', value: '旅館' });
  g.set(2, 1, '小甲'); o = g.post('webLoad').orders[0]; assert.equal(o.payments[0].name, '小甲'); assert.equal(o.left, 4000); assert.equal(o.item, '旅館');
});

test('開放訂單：自己全付只標記多出、還沒付、拿回來改', () => {
  const g = fakeGoogle(bank), both = ['小明', '小華'], ref = o => ({ row: o.row, item: o.item, date: o.date, amount: o.amount });
  let r = g.spend({ amount: 1000, share: both, item: '房間', payer: '小明', flag: true });
  assert(r.open); assert.equal(r.state.debts.length, 0); assert.equal(r.state.orders[0].left, 0);
  r = g.post('webClaimExtra', 'a', ref(r.state.orders[0]), { name: '小華', ...jp(200) }); near(r.state.debts[0].amounts['日圓'], 600);
  r = g.spend({ amount: 500, share: both, item: '船票', open: true, by: '小明', paid: jp(500) }); assert(!r.open); // 其實付滿了
  r = g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明' }); assert(r.open); assert.equal(r.state.orders[1].left, 500);
  r = g.post('webClaimPayment', 'b', ref(r.state.orders[1]), { name: '小明', amount: 100, currency: '日圓', pay: '刷卡', date: '2027-02-21' });
  r = g.post('webRemoveOrder', 'c', ref(r.state.orders[1]), '小明');
  assert.equal(r.state.orders.length, 1); assert.equal(g.sheet('分帳付款').getLastRow(), 1);
  assert.throws(() => g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(510) }), /超過總金額/);
});

test('每一筆消費都會回傳，還沒分攤的有標記', () => {
  const g = fakeGoogle(bank), both = ['小明', '小華'];
  g.spend({ amount: 100, share: both, item: '水', payer: '小明' }); g.spend({ amount: 60, share: ['小華'], item: '茶', payer: '' });
  const s = g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(100) }).state.spends;
  assert.deepEqual([...s.map(o => o.item + o.open)], ['水false', '茶false', '車票true']); assert.equal(s[0].rate, 0.2); assert.equal(s[2].payments[0].amount, 100);
  g.sheet('分帳消費').getRange(5, 1, 1, 4).setValues([['2027/2/21', '沒填完', '餐飲', 500]]); assert.equal(g.post('webLoad').spends.length, 3);
});

test('先結特定幾筆：剛好結清、只給一部分、取消', () => {
  const g = fakeGoogle(bank), all = [...'甲乙丙'];
  all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
  g.spend({ amount: 3000, currency: '台幣', payer: '甲', share: all, item: '飯店', date: '2027-01-05' });
  g.spend({ amount: 1000, payer: '甲', share: all, item: '拉麵、餃子' }); let s = g.spend({ amount: 600, payer: '甲', share: all, item: '計程車' }).state;
  const left = (s, who) => Object.fromEntries(s.owing.filter(l => l.from === who).map(l => [l.item, Math.round(l.left * 100) / 100]));
  const ref = n => s.owing.filter(l => l.from === '乙' && n.includes(l.item)).map(({ row, item, date }) => ({ row, item, date }));
  assert.deepEqual(left(s, '乙'), { 飯店: 1000, '拉麵、餃子': 333.33, 計程車: 200 });
  let r = g.give({ from: '乙', to: '甲', amount: 533, items: ref(['拉麵、餃子', '計程車']) });
  assert.deepEqual([...r.done], ['拉麵、餃子', '計程車']); near(r.amount, 533.3333);
  assert.deepEqual(left(r.state, '乙'), { 飯店: 1000, '拉麵、餃子': 0, 計程車: 0 }); assert.deepEqual(left(r.state, '丙'), left(s, '丙'));
  near(r.state.debts.find(d => d.from === '乙').amounts['台幣'], 1000);
  assert.throws(() => g.give({ from: '乙', to: '甲', amount: 1, items: ref(['計程車']) }), /已經結清/);
  assert.throws(() => g.ungive({ ...r.state.repays[0], by: '甲' }), /只有給錢的人/);
  assert.deepEqual(left(g.ungive(r.state.repays[0]).state, '乙'), left(s, '乙'));
  // 用日圓給一部分：先結清計程車，飯店留著還差的
  r = g.give({ from: '乙', to: '甲', amount: 2200, items: ref(['計程車']).concat(ref(['飯店'])) });
  assert.deepEqual([...r.done], ['計程車']); assert.deepEqual(left(r.state, '乙'), { 飯店: 600, '拉麵、餃子': 333.33, 計程車: 0 });
  // 沒有寫哪一筆，從最舊的開始扣
  r = g.give({ from: '乙', to: '甲', amount: 500, currency: '台幣' }); assert.deepEqual(left(r.state, '乙'), { 飯店: 100, '拉麵、餃子': 333.33, 計程車: 0 });
  // 給得比選的多，多的也從總欠款扣
  r = g.give({ from: '乙', to: '甲', amount: 433, items: ref(['拉麵、餃子']) }); assert.deepEqual(left(r.state, '乙'), { 飯店: 80.07, '拉麵、餃子': 0, 計程車: 0 });
  assert.throws(() => g.give({ from: '丙', to: '甲', amount: 5, by: '甲' }), /只能記自己/);
  // 改項目名稱，結清的還是結清
  const e = g.sheet('分帳消費'); e.getRange(4, 2).setValue('的士'); g.context.X.onEdit({ range: e.getRange(4, 2), oldValue: '計程車', value: '的士' });
  assert.equal(left(g.post('webLoad'), '乙')['的士'], 0);
});

test('每一筆還沒結清的加起來，等於每個人的欠款', () => {
  for (let k = 0; k < 30; k++) {
    const g = fakeGoogle(bank), all = [...'甲乙丙丁戊'], pick = a => a[Math.floor(Math.random() * a.length)], some = () => all.filter(() => Math.random() < 0.7).concat(all[0]).filter((n, i, a) => a.indexOf(n) === i);
    all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
    let s;
    for (let i = 0; i < 6; i++) s = g.spend({ amount: 500 + Math.floor(Math.random() * 9999), currency: pick(['日圓', '台幣']), payer: pick(all), share: some(), item: '第' + i, date: '2027-02-2' + i }).state;
    for (let i = 0; i < 8; i++) {
      const l = pick(s.owing.filter(v => v.left)); if (!l) break;
      const same = s.owing.filter(v => v.left && v.from === l.from && v.to === l.to), c = pick(['日圓', '台幣']);
      s = g.give({ from: l.from, to: l.to, currency: c, amount: 1 + Math.floor(Math.random() * 2000), items: Math.random() < 0.7 ? same.slice(0, 2) : [] }).state;
      s.owing.forEach(v => assert(v.left >= 0 && v.left <= v.due + 0.01));
      all.forEach(n => {
        const value = v => v.currency === '台幣' ? v.left : v.left * v.rate, sum = s.owing.filter(v => v.from === n).reduce((t, v) => t + value(v), 0), debt = s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts['台幣'], 0);
        assert(sum <= debt + 0.6, n + ' 的每一筆加起來 ' + sum + ' 比欠款 ' + debt + ' 多');
      });
    }
  }
});

test('每天的行程，包含車站和時刻表', () => {
  const g = fakeGoogle(bank), s = g.sheet('分帳行程'), blank = ['', '', '', '', '', '', ''];
  s.getRange(2, 1, 4, 10).setValues([['2027/2/22', '10:07', '本町 C16 (地鐵站)', '', '地鐵/捷運', 12, '中央線', '', '', ''], ['2027/2/21', '', '瀑布', ...blank],
    ['2027/2/22', '10:19', '大阪港 C11 (地鐵站)', '', '步行', 9, '', '', '', ''], ['2027/2/22', '10:28', '海遊館（休息）', 2, '', '', '要先買票', '商場', 'https://a.example', '']]);
  g.sheet('時刻表').getRange(2, 1, 1, 9).setValues([['2027/2/22', '本町 C16', '大阪港 C11', '中央線', '', 12, "'10:07 15|11:02", '', '']]);
  assert.equal(g.sheet('時刻表').hidden, true);
  const { plan, rides } = g.post('webLoad'), [a, b, c] = plan[1].steps;
  assert.deepEqual([...plan.map(d => d.date)], ['2027-02-21', '2027-02-22']);
  assert.deepEqual([a.label, a.name, a.kind, a.to, a.min], ['本町 C16 (地鐵站)', '本町 C16', 'via', '大阪港 C11', 12]);
  assert.deepEqual([b.to, c.stay, c.min, c.rest, c.rain, c.note], [undefined, 2, null, true, '商場', '要先買票']);
  assert.equal(JSON.stringify(rides), JSON.stringify([{ date: '2027-02-22', from: '本町 C16', to: '大阪港 C11', line: '中央線', type: '', min: 12, times: '10:07 15|11:02' }]));
});

test('原本是只有我的團，沿用裡面的行程分頁', () => {
  const g = fakeGoogle(bank), own = g.book.insertSheet('行程');
  g.books.sheets.splice(g.books.sheets.findIndex(s => s.name === '分帳行程'), 1);
  own.getRange(1, 1, 1, 12).setValues([['日期', '時間', '地點', '待幾小時', '怎麼去下一站', '要幾分鐘', '備註', '雨天備案', '地圖', '查班次', '網站代號', '網站備份']]);
  own.getRange(2, 1, 1, 3).setValues([['2027/2/22', '10:28', '海遊館']]);
  g.context.setUpWebsite();
  assert.equal(g.sheet('分帳行程'), null);
  assert.equal(g.post('webLoad').plan[0].steps[0].label, '海遊館');
});

test('消費記在哪一站花的，只有付錢的人可以改', () => {
  const g = fakeGoogle(bank), at = { item: '晚餐', date: '2027-02-21', amount: 1000 }, stop = () => g.post('webLoad').spends[0].stop;
  g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'], stop: '瀑布' });
  assert.equal(stop(), '瀑布');
  assert.throws(() => g.post('webSetStop', 's1', at, '商場', '小華'), /只有付錢的人/);
  g.post('webSetStop', 's2', at, '商場', '小明'); assert.equal(stop(), '商場');
  g.post('webSetStop', 's3', at, '', '小明'); assert.equal(stop(), '');
});

test('同一筆送兩次只記一次', () => {
  const g = fakeGoogle(bank), x = { amount: 100, payer: '小明', share: ['小明', '小華'], type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '水' };
  g.post('webSaveExpense', 'same', x); g.post('webSaveExpense', 'same', x);
  assert.equal(g.sheet('分帳消費').getLastRow(), 2);
});

test('隨機記帳：照結果還完，兩種幣別都歸零', () => {
  for (let k = 0; k < 40; k++) {
    const g = fakeGoogle(bank), all = [...'甲乙丙丁戊己庚'].slice(0, 2 + k % 6), pick = a => a[Math.floor(Math.random() * a.length)];
    all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n));
    for (let i = 0; i < 6; i++) g.spend({ amount: 1 + Math.floor(Math.random() * 9999), currency: pick(['日圓', '台幣']), pay: pick(['現金', '刷卡']), payer: pick(all), share: all.filter(() => Math.random() < 0.6).concat(all[0]).filter((n, i, a) => a.indexOf(n) === i) });
    for (let i = 0; i < 20; i++) { const d = g.post('webLoad').debts[0]; if (!d) break; const c = pick(['日圓', '台幣'].filter(n => d.amounts[n] > 0)); g.give({ from: d.from, to: d.to, currency: c, amount: d.amounts[c] }); }
    assert.equal(g.post('webLoad').debts.length, 0);
  }
});

test('改名字，之前的紀錄一起改', () => {
  const g = fakeGoogle(bank);
  g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'] }); g.give({ from: '小華', to: '小明', amount: 10 });
  const before = g.post('webLoad').debts[0].amounts['日圓'];
  g.set(3, 1, '王小華');
  const s = g.post('webLoad'); assert.equal(s.debts[0].from, '王小華'); near(s.debts[0].amounts['日圓'], before);
});

test('欄位換順序、多加欄位也找得到；改掉名稱會說清楚', () => {
  const g = fakeGoogle(bank), s = g.sheet('分帳消費');
  s.data[0].reverse(); s.data[0].push('我自己加的');
  near(g.spend({ amount: 200, payer: '小明', share: ['小明', '小華'] }).state.debts[0].amounts['日圓'], 100);
  s.data[0][s.data[0].indexOf('金額')] = '多少錢';
  assert.throws(() => g.post('webLoad'), /找不到「金額」/);
});

test('自己在試算表填的列，打開網站會補匯率；不完整的列會寫出來', () => {
  const g = fakeGoogle(bank), s = g.sheet('分帳消費');
  s.getRange(2, 1, 1, 10).setValues([['2027/2/21', '自己填的', '餐飲', 1000, '日圓', '刷卡', '', '', '小明', '小明、小華']]);
  near(g.post('webLoad').debts[0].amounts['台幣'], 99);
  s.getRange(3, 1, 1, 4).setValues([['2027/2/21', '沒填完', '餐飲', 500]]);
  g.post('webLoad'); assert(g.sheet('分帳結果').data.flat().some(v => String(v).includes('分帳消費 第 3 列')));
});

test('國內旅行只有一種錢；銀行連不上時改用 Google 財經；自己填匯率', () => {
  const g = fakeGoogle(null);
  assert.equal(g.post('webLoad').rateNames['現金'], 'Google 財經');
  g.set(4, 5, '自己填'); g.set(5, 5, 0.21); g.set(6, 5, 0.22);
  assert.equal(g.post('webLoad').rates['刷卡'], 0.22);
  g.set(2, 5, '台幣（TWD）');
  const s = g.spend({ amount: 100, currency: '台幣', payer: '小明', share: ['小明', '小華'] }).state;
  assert.equal(s.currencies.length, 1); assert.deepEqual({ ...s.debts[0].amounts }, { '台幣': 50 });
});

test('沒有即期匯率的幣別，刷卡改用現金匯率', () => {
  const g = fakeGoogle([{ date: '2027-02-19', cash_sell: 8.4, spot_sell: 0 }]);
  g.set(2, 5, '馬來幣（MYR）'); const s = g.post('webLoad');
  assert.equal(s.rates['刷卡'], 8.4); assert.equal(s.currencies[0].digits, 2);
});

test('沒有通行碼、金額不對、名字不對都會被擋', () => {
  const g = fakeGoogle(bank), bad = g.context.doPost({ postData: { contents: JSON.stringify({ key: 'x', name: 'webLoad', args: [] }) } });
  assert(/網址不能用/.test(bad.error));
  assert.throws(() => g.spend({ amount: -5, payer: '小明', share: ['小明'] }), /大於 0/);
  assert.throws(() => g.spend({ amount: 5, payer: '別人', share: ['小明'] }), /對不上/);
});

test('允許通知的人會收到通知', () => {
  const g = fakeGoogle(bank), e = crypto.createECDH('prime256v1'); e.generateKeys();
  g.post('webSavePhone', '小明', { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } });
  assert.equal(g.give({ from: '小華', to: '小明', amount: 100, by: '小華' }).notice, 'sent');
  assert(g.books.fetched.includes('https://fcm.googleapis.com/fcm/send/x'));
});
