import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { AccountState, isBought, isPending, toNumber } from '../../backend/personal/index.js';
import { FakeServices } from '../support/fake-services.js';
import { createPhone } from '../support/test-backend.js';

const JPY = { name: '日圓', code: 'JPY' };

Given('我在「{word}」這一團，匯率是 {float}', async function (title, rate) {
  this.phone = createPhone(new FakeServices({ rate }));
  this.api = this.phone.api;
  this.trip = await this.api.trips.create({ title, currency: JPY });
  await this.api.trips.refresh(this.trip.id);
});

const itemNamed = (world, name) => world.api.purchases.items(world.trip.id).find(item => item.name === name);

Given('要幫 {string} 買 {string}，預期 {int} 日圓', function (who, name, price) {
  const draft = this.api.purchases.draft(this.trip.id, { who });
  this.api.purchases.save({ ...draft, name, price: String(price) });
});

async function record(world, { amount, currency = '日圓', bought }) {
  const base = world.record || world.api.expenses.draft(world.trip.id);
  const choices = bought.map(([name, spent]) => ({ id: itemNamed(world, name).id, amount: String(spent) }));
  world.error = '';
  try {
    world.record = await world.api.expenses.save({ ...base, amount: String(amount), currency, bought: choices });
  } catch (error) {
    world.error = error.message;
  }
}

When(/^我記一筆 (\d+) (日圓|台幣)，其中 "([^"]+)" 花了 (\d+)$/, function (amount, currency, name, spent) {
  return record(this, { amount, currency, bought: [[name, spent]] });
});

When('我記一筆 {int} 日圓，其中 {string} 花了 {int}，{string} 花了 {int}', function (amount, first, a, second, b) {
  return record(this, {
    amount,
    bought: [
      [first, a],
      [second, b]
    ]
  });
});

Given('我記了一筆 {int} 日圓，其中 {string} 花了 {int}', function (amount, name, spent) {
  return record(this, { amount, bought: [[name, spent]] });
});

When('我把 {string} 改成花了 {int}', function (name, spent) {
  return record(this, { amount: this.record.amount, bought: [[name, spent]] });
});

When('我改成這筆買的是 {string}，花了 {int}', function (name, spent) {
  return record(this, { amount: this.record.amount, bought: [[name, spent]] });
});

When('我刪掉那筆帳', function () {
  return this.api.expenses.remove(this.record.id);
});

When('我刪掉代購 {string}', function (name) {
  this.api.purchases.remove(itemNamed(this, name).id);
  if (this.record) this.record = this.api.expenses.find(this.record.id);
});

Given('{string} 打算 {string} 在 {string} 買', function (name, date, stop) {
  this.api.purchases.save({ ...itemNamed(this, name), date, stop });
});

Then('{string} 還是打算 {string} 在 {string} 買', function (name, date, stop) {
  const item = itemNamed(this, name);
  assert.deepEqual([item.date, item.stop], [date, stop]);
});

When('那筆帳換到「{word}」這一團', async function (title) {
  const other = await this.api.trips.create({ title, currency: JPY });
  await this.api.expenses.save(this.api.expenses.changeTrip(this.api.expenses.edit(this.record.id), other.id));
});

Given('改版以前就記了 {string} 實際花了 {int}', function (name, spent) {
  this.api.purchases.save({ ...itemNamed(this, name), real: String(spent), realCurrency: '日圓' });
});

Given('已經跟 {string} 收了 {int} 日圓', function (who, amount) {
  this.api.buyers.settleAccount(this.trip.id, who);
  assert.equal(toNumber(this.api.buyers.account(this.trip.id, who).got[0].amount), amount);
});

When('我按了退錢了', function () {
  this.api.buyers.settleAccount(this.trip.id, this.who);
});

Then('{string} 是買了，實際花了 {int} {word}', function (name, amount, currency) {
  const item = itemNamed(this, name);
  assert.ok(isBought(item));
  assert.deepEqual([toNumber(item.real), item.realCurrency], [amount, currency]);
});

Then('{string} 還沒買', function (name) {
  assert.ok(isPending(itemNamed(this, name)));
});

Then('這筆帳裡自己的是 {int} 日圓', function (amount) {
  assert.equal(this.api.expenses.preview(this.record).own, amount);
});

Then('我總共花了 {string}', function (text) {
  assert.equal(this.api.trips.list()[0].spent, text);
});

Then('不能存，因為 {string}', function (message) {
  assert.equal(this.error, message);
});

Then('要跟 {string} 收 {int} 日圓', function (who, amount) {
  const account = this.api.buyers.account(this.trip.id, who);
  assert.deepEqual([account.state, account.left], [AccountState.OWES, amount]);
});

Then('要退 {string} {int} 日圓', function (who, amount) {
  this.who = who;
  const account = this.api.buyers.account(this.trip.id, who);
  assert.deepEqual([account.state, account.left], [AccountState.REFUND, -amount]);
});

Then('跟 {string} 已經結清', function (who) {
  assert.equal(this.api.buyers.account(this.trip.id, who).state, AccountState.SETTLED);
});

Then('不用再跟 {string} 算錢', function (who) {
  assert.equal(this.api.buyers.account(this.trip.id, who), undefined);
});
