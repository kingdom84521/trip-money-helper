// 自己加入、認領名單上的名字、改名字。兩種帳本都要對。
import assert from 'node:assert';
import { it as test } from 'node:test';
import { fakeAppsScript } from '../support/fake-apps-script.js';

const bank = [{ date: '2027-02-19', cash_sell: 0.2, spot_sell: 0.198 }];
const MING = 'ming'.padEnd(20, '0');
const HUA = 'hua'.padEnd(20, '0');

let count = 0;
const join = (g, id, data = {}) => g.post('webJoin', `j${++count}`, { id, ...data });
const rename = (g, id, name) => g.post('webRename', `n${++count}`, id, name);
const people = g => g.post('webLoad').people.map(p => [p.name, p.isClaimed]);
const tagOf = (g, name) => g.post('webLoad').people.find(p => p.name === name).tag;

test('名單是空的，自己加入就會寫進去', () => {
  const g = fakeAppsScript(bank, { names: [] });
  const { state, name } = join(g, MING, { name: ' 小明 ' });
  assert.equal(name, '小明');
  assert.deepEqual([...state.names], ['小明']);
  join(g, HUA, { name: '小華' });
  assert.deepEqual(people(g), [
    ['小明', true],
    ['小華', true]
  ]);
  assert.equal(JSON.stringify(g.post('webLoad')).includes(MING), false); // 別人看不到 id
});

test('同一支手機加入兩次，還是同一個人', () => {
  const g = fakeAppsScript(bank, { names: [] });
  const first = join(g, MING, { name: '小明' });
  const again = join(g, MING, { name: '小明' });
  assert.equal(first.tag, again.tag);
  assert.equal(join(g, MING).name, '小明'); // 換手機，只知道 id
  assert.equal(join(g, HUA).name, ''); // 沒加入過
  assert.equal(people(g).length, 1);
});

test('名單上先填好的可以認領，認領過就不能再選', () => {
  const g = fakeAppsScript(bank);
  assert.throws(() => join(g, MING, { name: '小明' }), /已經在名單上/);
  const tag = tagOf(g, '小明');
  assert.equal(join(g, MING, { tag }).name, '小明');
  assert.throws(() => join(g, HUA, { tag }), /已經有人是「小明」/);
  assert.throws(() => join(g, HUA, { name: '小明' }), /已經有人叫「小明」/);
});

test('不能當名字的會說', () => {
  const g = fakeAppsScript(bank);
  ['', '甲、乙', '大家認領', '當場結清', '=1+1', '一'.repeat(21)].forEach(name =>
    assert.throws(() => join(g, MING, { name: name || ' ', tag: '' }), /名字/)
  );
  assert.throws(() => join(g, 'short', { name: '小丁' }), /重新整理/);
});

test('改名字，以前記過的一起改，欠款不變；別人還在用舊的名字送也對得到', () => {
  const g = fakeAppsScript(bank, { names: ['小明', '小明 2', '小華'] });
  join(g, MING, { tag: tagOf(g, '小明') });
  const share = ['小明', '小明 2', '小華'];
  g.spend({ amount: 900, payer: '小明', share, extra: { 小明: { amount: 90, currency: '日圓' } } });
  g.spend({ amount: 600, open: true, share, by: '小明', paid: { amount: 100, currency: '日圓' }, item: '車票' });
  g.give({ from: '小華', to: '小明', amount: 10 });
  const before = g.post('webLoad');
  const { state } = rename(g, MING, '阿明');
  assert.equal(JSON.stringify(state.spends), JSON.stringify(before.spends).replace(/小明(?! 2)/g, '阿明'));
  assert.equal(JSON.stringify(state.debts), JSON.stringify(before.debts).replace(/小明(?! 2)/g, '阿明'));
  assert.deepEqual([...state.people[0].was], ['小明']);
  g.spend({ amount: 300, payer: '小明', share, item: '消夜' });
  const last = g.post('webLoad').spends.at(-1);
  assert.deepEqual([last.payer, [...last.share]], ['阿明', ['阿明', '小明 2', '小華']]);
  g.post('webClaimPayment', 'c1', last.item === '消夜' && state.orders.find(o => o.item === '車票'), {
    name: '小明',
    amount: 100,
    currency: '日圓',
    pay: '現金',
    date: '2027-02-21'
  });
});

test('只能改自己的，不能改成別人現在或以前的名字；可以改回來', () => {
  const g = fakeAppsScript(bank);
  assert.throws(() => rename(g, MING, '阿明'), /只能改自己的名字/);
  join(g, MING, { tag: tagOf(g, '小明') });
  join(g, HUA, { tag: tagOf(g, '小華') });
  assert.throws(() => rename(g, MING, '小華'), /已經有人叫/);
  rename(g, HUA, '阿華');
  assert.throws(() => rename(g, MING, '小華'), /有別人用過了/);
  assert.equal(rename(g, HUA, '小華').name, '小華');
});

test('在試算表直接改名單：改名字、換順序、拿掉，還是同一個人', () => {
  const g = fakeAppsScript(bank);
  const tag = join(g, MING, { tag: tagOf(g, '小明') }).tag;
  g.set(2, 1, '阿明');
  assert.equal(join(g, MING).name, '阿明');
  g.sheet('分帳設定').getRange(2, 1).setValue('小華');
  g.sheet('分帳設定').getRange(3, 1).setValue('阿明');
  assert.deepEqual({ ...join(g, MING), state: null }, { tag, name: '阿明', state: null });
  g.sheet('分帳設定').getRange(3, 1).setValue('');
  assert.equal(join(g, MING).name, '');
  assert.deepEqual(people(g), [['小華', false]]);
});

test('改名字改到一半斷掉，下次接著改完', () => {
  const g = fakeAppsScript(bank);
  join(g, MING, { tag: tagOf(g, '小明') });
  g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'] });
  const { flush } = g.context.SpreadsheetApp;
  const { name } = g.sheet('分帳付款');
  g.sheet('分帳付款').name = '不見了';
  assert.throws(() => rename(g, MING, '阿明'));
  Object.assign(g.book.getSheetByName('不見了'), { name });
  g.context.SpreadsheetApp.flush = flush;
  const state = g.post('webLoad');
  assert.deepEqual([...state.names], ['阿明', '小華']);
  assert.equal(state.spends[0].payer, '阿明');
});

test('有人弄丟手機：全部放開之後，可以重新認領', () => {
  const g = fakeAppsScript(bank);
  const tag = tagOf(g, '小明');
  join(g, MING, { tag });
  g.context.letEveryoneRejoin();
  assert.deepEqual(people(g), [
    ['小明', false],
    ['小華', false]
  ]);
  assert.equal(join(g, HUA, { tag }).name, '小明');
});

test('大阪的帳本：加入、滿了、改名字連以前的紀錄一起改', () => {
  const g = fakeAppsScript(bank, { ledger: 'osaka-kyoto', names: ['甲', '乙', '丙', '丁'] });
  const { context: ledger } = g;
  ledger.settlePeople_();
  const tag = ledger.publicPeople_()[0].tag;
  ledger.join_({ id: MING, tag });
  ledger.join_({ id: HUA, name: '戊' });
  assert.throws(() => ledger.join_({ id: 'x'.repeat(20), name: '己' }), /最多 5 個人/);
  const put = (title, row, cells) =>
    Object.entries(cells).forEach(([c, v]) => g.sheet(title).getRange(row, Number(c)).setValue(v));
  put('消費紀錄', 4, { 2: '甲', 10: '甲' });
  put('消費紀錄', 5, { 2: '晚餐', 10: '乙' });
  put('付款紀錄', 2, { 2: '甲', 3: '甲', 4: 100 });
  put('分帳', 11, { 2: '乙', 3: '甲', 4: 50 });
  ledger.rename_(MING, '阿甲');
  const at = (title, row, column) => g.sheet(title).getRange(row, column).getValue();
  assert.deepEqual(
    [at('消費紀錄', 4, 10), at('消費紀錄', 4, 2), at('消費紀錄', 5, 10), at('付款紀錄', 2, 3), at('付款紀錄', 2, 2)],
    ['阿甲', '甲', '乙', '阿甲', '甲']
  );
  assert.deepEqual([at('分帳', 3, 1), at('分帳', 11, 2), at('分帳', 11, 3)], ['阿甲', '乙', '阿甲']);
  assert.equal(ledger.currentNames_()('甲'), '阿甲');
});
