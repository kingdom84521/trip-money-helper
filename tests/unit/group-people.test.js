// 自己加入、認領名單上的名字、改名字。
import assert from 'node:assert';
import { it as test } from 'node:test';
import { openGroup } from '../support/fake-group.js';

const MING = 'ming'.padEnd(20, '0');
const HUA = 'hua'.padEnd(20, '0');

let count = 0;
const join = (g, id, data = {}) => g.post('webJoin', `j${++count}`, { id, ...data });
const rename = (g, id, name) => g.post('webRename', `n${++count}`, id, name);
const people = async g => (await g.load()).people.map(p => [p.name, p.isClaimed]);
const tagOf = async (g, name) => (await g.load()).people.find(p => p.name === name).tag;

test('名單是空的，自己加入就會寫進去', async () => {
  const g = await openGroup({ names: [] });
  const { state, name } = await join(g, MING, { name: ' 小明 ' });
  assert.equal(name, '小明');
  assert.deepEqual([...state.names], ['小明']);
  await join(g, HUA, { name: '小華' });
  assert.deepEqual(await people(g), [
    ['小明', true],
    ['小華', true]
  ]);
  assert.equal(JSON.stringify(await g.load()).includes(MING), false); // 別人看不到 id
});

test('同一支手機加入兩次，還是同一個人', async () => {
  const g = await openGroup({ names: [] });
  const first = await join(g, MING, { name: '小明' });
  const again = await join(g, MING, { name: '小明' });
  assert.equal(first.tag, again.tag);
  assert.equal((await join(g, MING)).name, '小明'); // 換手機，只知道 id
  assert.equal((await join(g, HUA)).name, ''); // 沒加入過
  assert.equal((await people(g)).length, 1);
});

test('名單上先填好的可以認領，認領過就不能再選', async () => {
  const g = await openGroup();
  await assert.rejects(() => join(g, MING, { name: '小明' }), /已經在名單上/);
  const tag = await tagOf(g, '小明');
  assert.equal((await join(g, MING, { tag })).name, '小明');
  await assert.rejects(() => join(g, HUA, { tag }), /已經有人是「小明」/);
  await assert.rejects(() => join(g, HUA, { name: '小明' }), /已經有人叫「小明」/);
});

test('不能當名字的會說', async () => {
  const g = await openGroup();
  for (const name of [' ', '甲、乙', '大家認領', '當場結清', '=1+1', '一'.repeat(21)])
    await assert.rejects(() => join(g, MING, { name, tag: '' }), /名字/);
  await assert.rejects(() => join(g, 'short', { name: '小丁' }), /重新整理/);
});

test('改名字，以前記過的一起改，欠款不變；別人還在用舊的名字送也對得到', async () => {
  const g = await openGroup({ names: ['小明', '小明 2', '小華'] });
  await join(g, MING, { tag: await tagOf(g, '小明') });
  const share = ['小明', '小明 2', '小華'];
  await g.spend({ amount: 900, payer: '小明', share, extra: { 小明: { amount: 90, currency: '日圓' } } });
  await g.spend({ amount: 600, open: true, share, by: '小明', paid: { amount: 100, currency: '日圓' }, item: '車票' });
  await g.give({ from: '小華', to: '小明', amount: 10 });
  const before = await g.load();
  const { state } = await rename(g, MING, '阿明');
  assert.equal(JSON.stringify(state.spends), JSON.stringify(before.spends).replace(/小明(?! 2)/g, '阿明'));
  assert.equal(JSON.stringify(state.debts), JSON.stringify(before.debts).replace(/小明(?! 2)/g, '阿明'));
  assert.deepEqual([...state.people[0].was], ['小明']);
  await g.spend({ amount: 300, payer: '小明', share, item: '消夜' });
  const last = (await g.load()).spends.at(-1);
  assert.deepEqual([last.payer, [...last.share]], ['阿明', ['阿明', '小明 2', '小華']]);
  await g.post('webClaimPayment', 'c1', last.item === '消夜' && state.orders.find(o => o.item === '車票'), {
    name: '小明',
    amount: 100,
    currency: '日圓',
    pay: '現金',
    date: '2027-02-21'
  });
});

test('只能改自己的，不能改成別人現在或以前的名字；可以改回來', async () => {
  const g = await openGroup();
  await assert.rejects(() => rename(g, MING, '阿明'), /只能改自己的名字/);
  await join(g, MING, { tag: await tagOf(g, '小明') });
  await join(g, HUA, { tag: await tagOf(g, '小華') });
  await assert.rejects(() => rename(g, MING, '小華'), /已經有人叫/);
  await rename(g, HUA, '阿華');
  await assert.rejects(() => rename(g, MING, '小華'), /有別人用過了/);
  assert.equal((await rename(g, HUA, '小華')).name, '小華');
});

test('在試算表直接改名單：改名字、換順序、拿掉，還是同一個人', async () => {
  const g = await openGroup();
  const tag = (await join(g, MING, { tag: await tagOf(g, '小明') })).tag;
  g.sheet('分帳設定').type(2, 1, '阿明');
  assert.equal((await join(g, MING)).name, '阿明');
  g.sheet('分帳設定').type(2, 1, '小華');
  g.sheet('分帳設定').type(3, 1, '阿明');
  assert.deepEqual({ ...(await join(g, MING)), state: null }, { tag, name: '阿明', state: null });
  g.sheet('分帳設定').type(3, 1, '');
  assert.equal((await join(g, MING)).name, '');
  assert.deepEqual(await people(g), [['小華', false]]);
});

test('寫到一半斷線：沒寫進去就當作沒發生，其實寫進去了就不會重複', async () => {
  const g = await openGroup();
  await join(g, MING, { tag: await tagOf(g, '小明') });
  const expense = { type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '水', amount: 100 };
  const save = () => g.post('webSaveExpense', 'same', { ...expense, payer: '小明', share: ['小明', '小華'] });
  for (const how of ['before', 'after']) {
    g.spreadsheets.breakNextWrite = how;
    await assert.rejects(save);
  }
  assert.equal((await g.load()).spends.length, 1);
  await save();
  assert.equal((await g.load()).spends.length, 1);
  g.spreadsheets.breakNextWrite = 'after';
  await assert.rejects(() => rename(g, MING, '阿明'));
  const state = await g.load();
  assert.deepEqual([state.names, state.spends[0].payer, state.people[0].was], [['阿明', '小華'], '阿明', ['小明']]);
});

test('後端重新啟動之後，還是同一個人', async () => {
  const g = await openGroup();
  const { tag } = await join(g, MING, { tag: await tagOf(g, '小明') });
  g.restart();
  assert.equal((await join(g, MING)).tag, tag);
});

test('十個人同時加入，一個都不會少；同時用一樣的名字，只有一個人成功', async () => {
  const g = await openGroup({ names: [] });
  const ids = Array.from({ length: 10 }, (_, i) => String(i).repeat(16));
  await Promise.all(ids.map((id, i) => g.call(g.key, 'webJoin', [`j${id}`, { id, name: `第${i}個` }])));
  assert.equal((await g.load()).names.length, 10);
  const same = ids.map(id => g.call(g.key, 'webJoin', [`s${id}`, { id: `x${id}`, name: '小明' }]));
  const results = await Promise.allSettled(same);
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
});
