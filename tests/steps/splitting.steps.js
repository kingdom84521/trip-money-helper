import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { FakeServices } from '../support/fake-services.js';
import { createPhone } from '../support/test-backend.js';

const LEDGER_ID = 'AKfycb'.padEnd(72, 'x');
const MATCHING_CENTS = 0.01;

Given('{string} 和 {string} 在同一團，匯率是 {float}', async function (first, second, rate) {
  const services = new FakeServices({ rate, spotRate: rate });
  const { key } = services.openLedger(LEDGER_ID, [first, second]);
  this.services = services;
  this.phones = {};
  for (const name of [first, second]) {
    const phone = createPhone(services);
    await phone.api.trips.join(`https://example.com/?s=${LEDGER_ID}&k=${key}`);
    phone.api.trips.chooseMember(LEDGER_ID, name);
    this.phones[name] = phone;
  }
});

const apiOf = (world, name) => world.phones[name].api;
const refresh = (world, name) => apiOf(world, name).trips.refresh(LEDGER_ID);

async function latest(world, name) {
  await refresh(world, name);
  return apiOf(world, name);
}

async function attempt(world, work) {
  world.error = '';
  try {
    return await work();
  } catch (error) {
    world.error = error.message;
    return null;
  }
}

const draftFor = (api, { item, amount, ...rest }) => ({
  ...api.expenses.draft(LEDGER_ID),
  split: true,
  item,
  amount: String(amount),
  type: '餐飲',
  ...rest
});
const share = (world, name, content) =>
  attempt(world, () => apiOf(world, name).expenses.saveAndShare(draftFor(apiOf(world, name), content)));
const entryNamed = (api, item) => api.expenses.list(LEDGER_ID).find(entry => entry.item === item);
const orderNamed = (api, item) =>
  [...api.debts.waitingOrders(LEDGER_ID), ...api.debts.closedOrders(LEDGER_ID)].find(order => order.item === item);
const refOf = ({ row, item, date, amount }) => ({ row, item, date, amount });

Given('{string} 記一筆 {string} {int} 日圓，兩個人分', function (name, item, amount) {
  return share(this, name, { item, amount });
});

When('{string} 記一筆 {string} {int} 日圓，只有自己', function (name, item, amount) {
  return share(this, name, { item, amount, share: [name] });
});

/** 試算表記好了，但是回答沒有送到手機。 */
async function loseAnswer(world, work) {
  const ledger = world.services.ledgers.get(LEDGER_ID).context;
  const { doPost } = ledger;
  ledger.doPost = event => {
    doPost(event);
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(work(), /網路可能不穩/);
  ledger.doPost = doPost;
}

When('{string} 記一筆 {string} {int} 日圓，兩個人分，第一次斷線了又再按一次', async function (name, item, amount) {
  const api = apiOf(this, name);
  const record = draftFor(api, { item, amount });
  await loseAnswer(this, () => api.expenses.saveAndShare(record));
  await api.expenses.saveAndShare(record);
});

When('{string} 記一筆 {string} {int} 日圓，兩個人分，斷線之後改成 {int} 再按一次', async function (name, item, amount, changed) {
  const api = apiOf(this, name);
  const record = draftFor(api, { item, amount });
  await loseAnswer(this, () => api.expenses.saveAndShare(record));
  await api.expenses.saveAndShare({ ...record, amount: String(changed) });
});

When('{string} 記一筆 {string} {int} 日圓，各付各的', function (name, item, amount) {
  return share(this, name, { item, amount, settled: true });
});

When('{string} 先存著 {string} {int} 日圓，兩個人分', function (name, item, amount) {
  return apiOf(this, name).expenses.save(draftFor(apiOf(this, name), { item, amount }));
});

When('{string} 把 {string} 開放分攤', function (name, item) {
  const api = apiOf(this, name);
  return api.expenses.saveAndShare(entryNamed(api, item).record);
});

Given('{string} 記一筆 {string} {int} 日圓，兩個人分，自己付了 {int}', function (name, item, amount, mine) {
  return share(this, name, { item, amount, changed: true, mine: String(mine) });
});

Given('{string} 記一筆 {string} {int} 日圓，兩個人分，有人要多出', function (name, item, amount) {
  return share(this, name, { item, amount, flag: true });
});

Given('{string} 記一筆要退稅的 {string} {int} 日圓，兩個人分，在 {string}', function (name, item, amount, store) {
  return share(this, name, { item, amount, refund: true, store });
});

When('{string} 記一筆明天的 {string} {int} 日圓', function (name, item, amount) {
  return share(this, name, { item, amount, date: '2027-02-24' });
});

When('{string} 把 {string} 改成 {int} 日圓', function (name, item, amount) {
  const api = apiOf(this, name);
  return api.expenses.saveAndShare({ ...entryNamed(api, item).record, amount: String(amount) });
});

When('{string} 刪掉 {string}', function (name, item) {
  const api = apiOf(this, name);
  return api.expenses.remove(entryNamed(api, item).record.id);
});

When('{string} 把 {string} 改成在 {string} 花的', function (name, item, stop) {
  const api = apiOf(this, name);
  return api.expenses.save({ ...entryNamed(api, item).record, stop });
});

When('{string} 認領 {string} 付了 {int} 日圓', async function (name, item, amount) {
  const api = await latest(this, name);
  await api.debts.claimPayment(LEDGER_ID, refOf(orderNamed(api, item)), {
    amount: String(amount),
    currency: '日圓',
    pay: '現金'
  });
});

When('{string} 取消認領 {string}', async function (name, item) {
  const api = await latest(this, name);
  const order = orderNamed(api, item);
  await api.debts.undoPayment(
    LEDGER_ID,
    refOf(order),
    order.payments.find(payment => payment.name === name)
  );
});

When('{string} 在 {string} 多出 {int} 日圓', async function (name, item, amount) {
  const api = await latest(this, name);
  await api.debts.claimExtra(LEDGER_ID, refOf(orderNamed(api, item)), { amount: String(amount), currency: '日圓', more: false });
});

When('{string} 說 {string} 沒有人要多出', async function (name, item) {
  const api = await latest(this, name);
  await api.debts.dropExtra(LEDGER_ID, refOf(orderNamed(api, item)));
});

When('{string} 把 {string} 整筆拿回來改', async function (name, item) {
  const api = await latest(this, name);
  const order = orderNamed(api, item);
  assert.ok(order.canReopen);
  this.draft = await api.expenses.reopenOrder(LEDGER_ID, order);
});

When('{string} 給 {string} {int} 日圓，結 {string}', async function (name, to, amount, item) {
  const api = await latest(this, name);
  const draft = { ...api.debts.draftRepayment(LEDGER_ID, to), amount: String(amount) };
  const picks = api.debts
    .previewRepayment(draft)
    .lines.filter(line => line.item === item)
    .map(line => line.key);
  await api.debts.saveRepayment({ ...draft, picks });
});

When('{string} 說 {string} 的還錢記錯了', async function (name, item) {
  const api = await latest(this, name);
  const { repayment } = orderNamed(api, item).lines.find(line => line.from === name);
  await api.debts.undoRepayment(LEDGER_ID, repayment);
});

When('{string} 在海關確認了', function (name) {
  apiOf(this, name).refunds.confirmAll(LEDGER_ID);
});

When('{string} 收到 {string} 的退稅 {int} 日圓', async function (name, store, amount) {
  const { refunds } = apiOf(this, name);
  const shop = refunds.shops(LEDGER_ID).find(item => item.store === store);
  await refunds.receive(LEDGER_ID, shop.key, String(amount));
});

Then('{string} 要給 {string} {int} 日圓', async function (from, to, amount) {
  const api = await latest(this, from);
  const debt = api.debts.summary(LEDGER_ID).iOwe.find(item => item.to === to);
  assert.ok(Math.abs(debt.amounts['日圓'] - amount) < MATCHING_CENTS, `${JSON.stringify(debt)} 應該是 ${amount}`);
});

Then('沒有人欠錢', async function () {
  const [name] = Object.keys(this.phones);
  const api = await latest(this, name);
  assert.deepEqual(api.debts.summary(LEDGER_ID), { iOwe: [], theyOwe: [] });
});

Then('{string} 我花了 {string}', async function (name, text) {
  const api = await latest(this, name);
  assert.equal(api.trips.list()[0].spent, text);
});

Then('{string} 看不到 {string}', async function (name, item) {
  const api = await latest(this, name);
  assert.equal(orderNamed(api, item), undefined);
  assert.equal(entryNamed(api, item), undefined);
});

Then('團裡有 {int} 筆 {string}', async function (count, item) {
  const [name] = Object.keys(this.phones);
  const api = await latest(this, name);
  assert.equal(api.trips.context(LEDGER_ID).sharedExpenses.filter(order => order.item === item).length, count);
});

Then('{string} 的清單有 {int} 筆 {string}', function (name, count, item) {
  assert.equal(
    apiOf(this, name)
      .expenses.list(LEDGER_ID)
      .filter(entry => entry.item === item).length,
    count
  );
});

Then('{string} 的 {string} 還沒開放分攤', function (name, item) {
  assert.deepEqual(entryNamed(apiOf(this, name), item).missing, ['還沒開放分攤']);
});

const anyApi = world => latest(world, Object.keys(world.phones)[0]);

Then('{string} 還差 {int} 日圓，待認領', async function (item, amount) {
  const order = orderNamed(await anyApi(this), item);
  assert.deepEqual([order.open, order.isClaimable, order.left], [true, true, amount]);
});

Then('{string} 多出待認領', async function (item) {
  const order = orderNamed(await anyApi(this), item);
  assert.deepEqual([order.open, order.flag], [true, true]);
});

Then('{string} 已經分好了', async function (item) {
  assert.equal(orderNamed(await anyApi(this), item).open, false);
});

Then('團裡的 {string} 是在 {string} 花的', async function (item, stop) {
  assert.equal(orderNamed(await anyApi(this), item).stop, stop);
});

Then('表單裡是 {string} 1,000 日圓，自己付了 {int}', function (item, mine) {
  assert.deepEqual([this.draft.item, this.draft.amount, this.draft.mine], [item, '1,000', String(mine)]);
});

Then('{string} 看 {string} 已經結清', async function (name, item) {
  assert.equal(orderNamed(await latest(this, name), item).status, 'settled');
});

Then('{string} 看到 {string}', function (_, message) {
  assert.equal(this.error, message);
});

Given('{string} 記一筆 {string} {int} 日圓，兩個人分，還沒有人付', function (name, item, amount) {
  return share(this, name, { item, amount, changed: true, mine: '' });
});

When('{string} 認領 {string} 付了 {int} 日圓，斷線了又再按一次', async function (name, item, amount) {
  const api = await latest(this, name);
  const ref = refOf(orderNamed(api, item));
  const claim = () => api.debts.claimPayment(LEDGER_ID, ref, { amount: String(amount), currency: '日圓', pay: '現金' });
  await loseAnswer(this, claim);
  await claim();
});

When('{string} 刪掉 {string}，斷線了又再按一次', async function (name, item) {
  const { expenses } = apiOf(this, name);
  const { id } = entryNamed(apiOf(this, name), item).record;
  await loseAnswer(this, () => expenses.remove(id));
  await expenses.remove(id);
});

When('{string} 刪掉 {string}，斷線了，重新整理再按一次', async function (name, item) {
  const { expenses } = apiOf(this, name);
  const { id } = entryNamed(apiOf(this, name), item).record;
  await loseAnswer(this, () => expenses.remove(id));
  await refresh(this, name);
  await expenses.remove(id);
});

When('{string} 刪掉 {string}，斷線了，改成重新開放分攤', async function (name, item) {
  const { expenses } = apiOf(this, name);
  const { id } = entryNamed(apiOf(this, name), item).record;
  await loseAnswer(this, () => expenses.remove(id));
  assert.equal(expenses.mustShare(expenses.edit(id)), true);
  await expenses.saveAndShare(expenses.edit(id));
});

When('{string} 把 {string} 整筆拿回來改，斷線了，重新整理後刪掉', async function (name, item) {
  const api = await latest(this, name);
  await loseAnswer(this, () => api.expenses.reopenOrder(LEDGER_ID, orderNamed(api, item)));
  await refresh(this, name);
  await api.expenses.remove(entryNamed(api, item).record.id);
});

const shopNamed = (world, name, store) =>
  apiOf(world, name)
    .refunds.shops(LEDGER_ID)
    .find(shop => shop.store === store);

When('{string} 收到 {string} 的退稅 {int} 日圓，斷線了', async function (name, store, amount) {
  const { refunds } = apiOf(this, name);
  await loseAnswer(this, () => refunds.receive(LEDGER_ID, shopNamed(this, name, store).key, String(amount)));
});

Then('{string} 在 {string} 的退稅是「{}」', function (name, store, state) {
  assert.equal(shopNamed(this, name, store).state, state);
});

When('{string} 刪掉 {string}，試算表刪了但是說出錯，又再按一次', async function (name, item) {
  const { expenses } = apiOf(this, name);
  const { id } = entryNamed(apiOf(this, name), item).record;
  const ledger = this.services.ledgers.get(LEDGER_ID).context;
  const { doPost } = ledger;
  ledger.doPost = event => {
    doPost(event);
    return { error: 'Exceeded maximum execution time' };
  };
  await assert.rejects(expenses.remove(id), /試算表那邊出錯了/);
  ledger.doPost = doPost;
  await refresh(this, name);
  await expenses.remove(id);
});
