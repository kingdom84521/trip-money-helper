import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeServices, GROUP_ID } from '../support/fake-services.js';
import { createPhone } from '../support/test-backend.js';

/** 幾支手機在同一團，有人改名字、換手機、斷線。 */

async function openTrip(names) {
  const services = new FakeServices();
  const { key, ledger } = await services.openLedger(names);
  const link = `https://example.com/?s=${GROUP_ID}&k=${key}`;
  const newPhone = async () => {
    const { api } = createPhone(services);
    await api.trips.join(link);
    return api;
  };
  /** 名單代號出來以前就選好自己是誰的人。 */
  const oldUser = async name => {
    const api = await newPhone();
    api.members.choose(GROUP_ID, name);
    await api.trips.refresh(GROUP_ID);
    return api;
  };
  return { services, ledger, newPhone, oldUser };
}

const me = api => api.trips.find(GROUP_ID).me;
const dinner = api => ({ ...api.expenses.draft(GROUP_ID), split: true, item: '晚餐', type: '餐飲', amount: '1000' });
const onlyRecord = api => api.expenses.list(GROUP_ID)[0].record;

test('還沒開放分攤的帳，別人改了名字也跟著改，之後照樣分得出去', async () => {
  const { oldUser } = await openTrip(['阿德', '小美']);
  const [de, mei] = [await oldUser('阿德'), await oldUser('小美')];
  await mei.expenses.save(dinner(mei));
  await de.members.rename(GROUP_ID, '德哥');
  await mei.trips.refresh(GROUP_ID);
  assert.deepEqual(onlyRecord(mei).share, ['德哥', '小美']);
  await mei.expenses.saveAndShare(mei.expenses.edit(onlyRecord(mei).id));
  assert.deepEqual(mei.trips.context(GROUP_ID).state.debts[0].from, '德哥');
});

test('別人改了名字，我這支手機還沒更新就記帳，也記得進去；記好的還拿得回來', async () => {
  const { oldUser } = await openTrip(['阿德', '小美']);
  const [de, mei] = [await oldUser('阿德'), await oldUser('小美')];
  await mei.expenses.saveAndShare(dinner(mei));
  await de.members.rename(GROUP_ID, '德哥');
  await mei.expenses.saveAndShare({ ...dinner(mei), item: '消夜' });
  assert.deepEqual(
    mei.trips.context(GROUP_ID).sharedExpenses.map(({ share }) => share),
    [
      ['德哥', '小美'],
      ['德哥', '小美']
    ]
  );
  for (const { record } of mei.expenses.list(GROUP_ID)) await mei.expenses.remove(record.id);
  assert.deepEqual(mei.trips.context(GROUP_ID).sharedExpenses, []);
});

test('自己改名字，記過的帳改金額還是同一筆', async () => {
  const { oldUser } = await openTrip(['阿德', '小美']);
  const de = await oldUser('阿德');
  await de.expenses.saveAndShare(dinner(de));
  await de.members.rename(GROUP_ID, '德哥');
  assert.equal(me(de), '德哥');
  assert.equal(onlyRecord(de).opened.sent.payer, '德哥');
  await de.expenses.saveAndShare({ ...de.expenses.edit(onlyRecord(de).id), amount: '2000' });
  assert.deepEqual(
    de.trips.context(GROUP_ID).sharedExpenses.map(({ payer, amount }) => [payer, amount]),
    [['德哥', 2000]]
  );
});

test('加入的時候斷線，重按還是同一個人；之後就算沒重按也認得出來', async () => {
  const { ledger, newPhone } = await openTrip([]);
  const api = await newPhone();
  ledger.intercept = async call => {
    await call();
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(api.members.join(GROUP_ID, '阿德'));
  ledger.intercept = null;
  await api.members.join(GROUP_ID, '阿德');
  assert.deepEqual([me(api), api.members.canRename(GROUP_ID)], ['阿德', true]);
  assert.deepEqual(api.trips.context(GROUP_ID).members, ['阿德']);
});

test('同一個人有兩支手機：後來的照常記，但是不能改名字', async () => {
  const { oldUser } = await openTrip(['阿德', '小美']);
  const [first, second] = [await oldUser('阿德'), await oldUser('阿德')];
  assert.deepEqual([first.members.canRename(GROUP_ID), second.members.canRename(GROUP_ID)], [true, false]);
  await first.members.rename(GROUP_ID, '德哥');
  await second.trips.refresh(GROUP_ID);
  assert.equal(me(second), '德哥');
});
