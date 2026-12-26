// 用假的試算表測「新的旅行」的帳本。執行：node tests/新的旅行.test.js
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
    setFrozenRows() {} setColumnWidth() { return this; }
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
    UrlFetchApp: { getRequest() {}, fetch: u => { books.fetched.push(u); if (!bankRows) throw new Error('連不上'); return { getContentText: () => JSON.stringify({ data: bankRows }) }; }, fetchAll: rs => rs.map(r => { books.fetched.push(r.url); return { getResponseCode: () => 201 }; }) },
    Utilities: {
      DigestAlgorithm: {}, getUuid: () => crypto.randomUUID(), formatDate: (d, _, f) => f === 'yyyy-MM-dd' ? day(d).split('/').map(n => n.padStart(2, '0')).join('-') : day(d), newBlob: t => ({ getBytes: () => bytes(Buffer.from(t)) }),
      computeDigest: (_, b) => bytes(crypto.createHash('sha256').update(buffer(b)).digest()), computeHmacSha256Signature: (v, k) => bytes(crypto.createHmac('sha256', buffer(k)).update(buffer(v)).digest()),
      base64EncodeWebSafe: b => buffer(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'), base64DecodeWebSafe: t => bytes(Buffer.from(t, 'base64url'))
    }
  };
  const context = vm.createContext(api);
  vm.runInContext(['共用/網站.gs', '共用/推播.gs', '新的旅行/帳本.gs'].map(read).join('\n') + '\n;this.X = { onEdit, bankRate_ };', context);
  context.setUpWebsite();
  const key = books.props.website_key;
  let id = 0;
  const post = (name, ...args) => { const r = context.doPost({ postData: { contents: JSON.stringify({ key, name, args }) } }); if (r.error) throw new Error(r.error); return r.value; };
  return {
    books, book, context, post, key, sheet: n => book.getSheetByName(n),
    set(r, c, v) { const s = book.getSheetByName('分帳設定'), range = s.getRange(r, c), oldValue = range.getValue(); range.setValue(v); context.X.onEdit({ range, oldValue, value: v }); },
    spend: x => post('webSaveExpense', 'e' + ++id, { type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '晚餐', ...x }),
    give: x => post('webSaveRepayment', 'r' + ++id, { method: '現金', date: '2027-02-21', currency: '日圓', ...x })
  };
}
const bank = [{ date: '2027-02-19', cash_sell: 0.2, spot_sell: 0.198 }];
const tw = amount => ({ amount, currency: '台幣' }), jp = amount => ({ amount, currency: '日圓' });
// 丁多出 5,000 日圓（1,000 元），戊多出 2,500 元
const fakeMixed = () => { const g = fakeGoogle(bank), all = [...'甲乙丙丁戊']; all.forEach((n, i) => g.sheet('分帳設定').getRange(i + 2, 1).setValue(n)); return g.spend({ amount: 32000, currency: '台幣', payer: '甲', share: all, extra: { 丁: jp(5000), 戊: tw(2500) }, item: '飯店' }); };
const near = (a, b) => assert(Math.abs(a - b) < 0.01, a + ' 應該是 ' + b);
const test = (name, work) => { work(); console.log('通過：' + name); };

test('空白試算表會建好四個分頁，重複執行不會再建', () => {
  const g = fakeGoogle(bank);
  assert.deepEqual(g.books.sheets.map(s => s.name), ['分帳設定', '分帳消費', '分帳還錢', '分帳結果']);
  g.context.setUpWebsite(); // 再執行一次不會重複建立，通行碼也不變
  assert.equal(g.books.sheets.length, 4); assert.equal(g.books.props.website_key, g.key);
  const s = g.post('webLoad');
  assert.deepEqual([...s.names], ['小明', '小華']); assert.equal(s.currencies[0].name, '日圓'); assert.equal(s.rates['現金'], 0.2); assert.equal(s.rates['刷卡'], 0.198); assert(s.pushKey);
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
  r = g.give({ from: '丙', to: owe.to, amount: Math.round(owe.amounts['日圓']), method: '銀行轉帳', by: owe.to });
  assert.equal(r.notice, 'self'); assert(!r.state.debts.some(d => d.from === '丙' && d.to === owe.to));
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

test('還沒付的先記下來，付了才算誰欠誰', () => {
  const g = fakeGoogle(bank), all = ['小明', '小華'], s = g.sheet('分帳消費'), at = h => s.data[0].indexOf(h) + 1;
  let r = g.spend({ amount: 10000, payer: '', planned: true, share: all, extra: { 小華: jp(2000) }, item: '旅館' });
  assert.equal(r.state.debts.length, 0); assert.equal(r.state.planned.length, 1);
  assert(g.sheet('分帳結果').data.flat().includes('1,200 元')); // (10000-2000)/2+2000 日圓
  assert(!g.sheet('分帳結果').data.flat().some(v => String(v).includes('不完整')));
  s.getRange(2, at('備註')).setValue('訂單');
  const plan = JSON.parse(JSON.stringify(r.state.planned[0])), paid = { type: '餐飲', pay: '刷卡', currency: '日圓', item: '旅館', date: '2027-02-22', amount: 11000, payer: '小明', share: all, extra: { 小華: jp(2000) } };
  s.getRange(2, at('誰多出多少')).setValue('小華  2,000日圓'); // 自己改過寫法也找得到
  r = g.spend({ ...paid, plan });
  assert.equal(s.getLastRow(), 2); assert.equal(s.getRange(2, at('備註')).getValue(), '訂單'); assert.equal(s.getRange(2, at('匯率')).getValue(), 0.198);
  assert.equal(r.state.planned.length, 0); near(r.state.debts[0].amounts['日圓'], 6500);
  r = g.spend({ ...plan, plan: paid }); assert.equal(r.state.debts.length, 0); assert.equal(r.state.planned.length, 1); // 反悔
  g.post('webUndoExpense', 'u3', plan); assert.equal(g.post('webLoad').planned.length, 0);
  assert.throws(() => g.spend({ ...paid, planned: true }), /還沒付錢/);
  g.spend({ ...plan }); const cell = s.getRange(2, at('誰先付')); cell.setValue('小明');
  g.context.X.onEdit({ range: cell, oldValue: '還沒付', value: '小明' }); assert.equal(s.getRange(2, at('匯率')).getValue(), '');
  assert.equal(g.post('webLoad').debts.length, 1);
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
    for (let i = 0; i < 20; i++) { const d = g.post('webLoad').debts[0]; if (!d) break; const c = pick(['日圓', '台幣']); g.give({ from: d.from, to: d.to, currency: c, amount: d.amounts[c] }); }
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
