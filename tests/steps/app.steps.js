import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { createPhone } from '../support/test-backend.js';

/** 操作 app 的共用步驟。只看得到、點得到的東西才算，跟人用起來一樣。 */

const JPY = { name: '日圓', code: 'JPY' };
const SETTLE_MS = 60;

const localTime = world => world.time.replace('+08:00', '');
const seedOf = phone => ({ ...phone.window.localStorage });

export async function settle(app) {
  await app.waitForTimeout(SETTLE_MS);
}

// ---------- 準備 ----------

/** 問過權限、連接過 Google 的手機。 */
export async function connectedPhone(world) {
  const phone = createPhone(world.services, localTime(world));
  phone.api.preferences.markIntroduced();
  await phone.api.connection.connect();
  return phone;
}

Given('我有「{word}」這一團，只有我', async function (title) {
  this.draft = await connectedPhone(this);
  this.trip = await this.draft.api.trips.create({ title, currency: JPY });
  await this.draft.api.trips.refresh(this.trip.id);
});

Given('我有「{word}」和「{word}」兩團，只有我', async function (first, second) {
  this.draft = await connectedPhone(this);
  await this.draft.api.trips.create({ title: first, currency: JPY });
  this.trip = await this.draft.api.trips.create({ title: second, currency: JPY });
});

Given('「大阪」有 {string}，我是 {string}', async function (names, me) {
  this.group = await this.services.openLedger(names.split(' '));
  this.me = me;
  this.draft = usedPhone(this);
  await joinAs(this.draft, this.group, me);
  this.trip = this.draft.api.trips.find(this.group.id);
});

/** 問過權限、選了只存在手機的手機。 */
function usedPhone(world) {
  const phone = createPhone(world.services, localTime(world));
  phone.api.preferences.markIntroduced();
  phone.api.account.keepOnPhone();
  return phone;
}

export async function joinAs(phone, { id, key }, me) {
  const { trips, members } = phone.api;
  await trips.join(`https://example.com/?s=${id}&k=${key}`);
  members.choose(id, me);
  await trips.refresh(id); // 選過的人會自動認領那個名字
  trips.finishWelcome(id);
}

function planTab(world) {
  if (world.trip.solo) return world.services.google.active.flatMap(file => file.tabs).find(tab => tab.title === '行程');
  const { ledger } = world.group;
  const title = '分帳行程';
  return { rows: ledger.tab(title).rows, put: (row, column, value) => ledger.type(title, row, column, value) };
}

const dateOf = text => {
  const [month, day] = text.split('/').map(Number);
  return `2027-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

Given(/^(\d+\/\d+) 的行程鎖定了$/, function (day) {
  return this.draft.api.planLocks.lock(this.trip.id, dateOf(day));
});

When(/^開團的人鎖定了 (\d+\/\d+) 的行程$/, async function (day) {
  const { ledger } = this.group;
  await ledger.post('webLockDay', `lock ${day}`, dateOf(day), ledger.owner);
});

Given('這一團是我開的', function () {
  const { id, owner } = this.group.ledger;
  this.draft.setOwner(id, owner);
});

Then(/^(\d+)\/(\d+) 的日期上有鎖頭$/, async function (month, day) {
  await this.app.getByRole('button', { name: `${month}月${day}日，已鎖定` }).waitFor();
});

When('試算表的行程把 {string} 改成 {string}', function (from, to) {
  const { rows } = planTab(this);
  const row = rows.find(cells => cells.includes(from));
  row[row.indexOf(from)] = to;
});

/** 一起的團的行程，日期在試算表裡是日期，不是文字。 */
Given('行程是', async function (table) {
  const tab = planTab(this);
  table.hashes().forEach((row, y) =>
    Object.entries(row).forEach(([name, value]) => {
      if (tab.rows[0].includes(name)) tab.put(y + 1, tab.rows[0].indexOf(name), value);
    })
  );
  if (this.trip.solo) await this.draft.api.sync.sync(this.trip);
  else await this.draft.api.trips.refresh(this.trip.id);
});

Given('我記過 {string} {int} {word}', async function (item, amount, currency) {
  await this.draft.api.expenses.save({
    ...this.draft.api.expenses.draft(this.trip.id),
    item,
    amount: String(amount),
    currency,
    type: '餐飲'
  });
});

Given('我要幫 {string} 買 {string}，單價 {int} 日圓', function (who, name, price) {
  const draft = this.draft.api.purchases.draft(this.trip.id, { who });
  this.draft.api.purchases.save({ ...draft, name, price: String(price) });
});

Given('我要幫 {string} 買 {string}，買不到就買 {string}', function (who, first, second) {
  const { purchases } = this.draft.api;
  const [a, b] = [first, second].map((name, index) => ({
    name,
    price: String(1000 - index * 200),
    qty: '1',
    currency: '日圓',
    photos: [],
    id: `wish${index}`
  }));
  purchases.save({ ...purchases.draft(this.trip.id, { who }), ...a, wishes: [a, b] });
});

Given('現在是 {string}', async function (text) {
  this.time = `${text.replace(' ', 'T')}:00+08:00`;
  if (this.app) await this.app.clock.setFixedTime(new Date(this.time));
});

Given('手機在 {float}, {float}，誤差 {int} 公尺', function (latitude, longitude, accuracy) {
  this.position = { latitude, longitude, accuracy };
});

Given('Google 地圖上有', function (table) {
  const places = table.hashes().map(({ 地點: name, 座標: text }) => {
    const [lat, lng] = text.split(',').map(Number);
    return [name, { lat, lng }];
  });
  this.services.places.known = Object.fromEntries(places);
});

Then('還沒有問過任何地點的座標', function () {
  assert.deepEqual(this.services.places.located, []);
});

// ---------- 打開 ----------

const openApp = async (world, name, { address = '', ...options } = {}) => {
  const app = await world.usePhone(name, { position: world.position, ...options });
  await app.goto(world.phone.url + address);
  await app.locator('header, .notice').first().waitFor();
  await settle(app);
};

Given('我打開 app', async function () {
  await openApp(this, this.me || '我', {
    seed: this.draft ? seedOf(this.draft) : {},
    address: this.trip ? `?s=${this.trip.id}${this.group ? `&k=${this.group.key}` : ''}` : ''
  });
});

Given('第一次打開 app', function () {
  return openApp(this, '我');
});

When('用捷徑 {string} 打開 app', function (name) {
  return openApp(this, '我', { seed: seedOf(this.draft), address: `?go=${name}` });
});

When('{string} 用自己的手機打開', async function (name) {
  const phone = usedPhone(this);
  await joinAs(phone, this.group, name);
  await openApp(this, name, { seed: seedOf(phone), address: `?s=${this.group.id}&k=${this.group.key}` });
});

When('{string} 用另一支手機打開', async function (name) {
  const phone = usedPhone(this);
  await joinAs(phone, this.group, name);
  await openApp(this, '另一支手機', { seed: seedOf(phone), address: `?s=${this.group.id}&k=${this.group.key}` });
});

When('換回 {string} 的手機', async function (name) {
  await this.usePhone(name);
});

When('用帶著 {string} 的網址打開 app', async function (name) {
  const members = await this.app.evaluate(id => JSON.parse(localStorage[`split_state_${id}`]).names, this.trip.id);
  await this.app.goto(`${this.phone.url}?s=${this.trip.id}&k=${this.group.key}&me=${members.indexOf(name)}`);
  await settle(this.app);
});

const shareAddress = ({ group }) => `?s=${group.id}&k=${group.key}`;

When('用別人分享的網址打開 app', function () {
  return openApp(this, '新朋友', { seed: seedOf(usedPhone(this)), address: shareAddress(this) });
});

When('用別人分享的網址第一次打開 app', function () {
  return openApp(this, '新朋友', { address: shareAddress(this) });
});

Given('我還有「{word}」這一團，只有我', async function (title) {
  const { connection, trips } = this.draft.api;
  await connection.connect();
  await trips.create({ title, currency: JPY });
  trips.touch(this.trip.id);
});

Given('「{word}」這一團只存在我的手機', async function (title) {
  this.draft = usedPhone(this);
  this.trip = await this.draft.api.trips.create({ title, currency: JPY });
});

/** 直接改手機裡記的 Google 狀態。 */
function changeAccount({ draft }, change) {
  const { localStorage } = draft.window;
  localStorage.setItem('split_google', JSON.stringify({ ...JSON.parse(localStorage.getItem('split_google')), ...change }));
}

Given('手機上是以前那種 Google 授權', function () {
  changeAccount(this, { on: true, grant: undefined });
});

Given('Google 的權限過期了', function () {
  changeAccount(this, { until: 1 });
});

Given('授權在 Google 那邊被取消了', function () {
  this.services.worker.isRevoked = true;
});

Given('瀏覽器會擋掉跳出來的視窗', function () {
  this.services.isPopupBlocked = true;
});

Given('我在 Google 那邊按了取消', function () {
  this.services.isDenied = true;
});

Then('Google 只問過 {int} 次', function (times) {
  assert.equal(this.services.asked, times);
});

When('在電腦打開 app', function () {
  return openApp(this, '電腦', { platform: 'Win32' });
});

Given('現在有 {int} 個人自己記帳', function (count) {
  this.services.fillSeats('solo', count);
});

Given('現在有 {int} 個人一起記帳', function (count) {
  this.services.fillSeats('group', count);
});

Given(/^(?:一起的團的)?後端壞掉了$/, function () {
  this.services.isServerBroken = true;
});

When('一起的團的後端好了', function () {
  this.services.isServerBroken = false;
});

When('回到 app', async function () {
  await this.app.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await settle(this.app);
});

When('重新整理', async function () {
  await this.app.reload();
  await this.app.locator('header').first().waitFor();
  await settle(this.app);
});

When('關掉再打開 app', async function () {
  const { context, url } = this.phone;
  const next = await context.newPage();
  next.setDefaultTimeout(4000);
  await next.clock.setFixedTime(new Date(this.time));
  await this.app.close();
  Object.assign(this.phone, { page: next });
  this.app = next;
  await next.goto(url);
  await next.locator('header').first().waitFor();
  await settle(next);
});

When('沒有網路了', async function () {
  this.services.isOffline = true;
  await this.phone.context.setOffline(true);
  await settle(this.app);
});

When('網路又有了', async function () {
  this.services.isOffline = false;
  await this.phone.context.setOffline(false);
  await settle(this.app);
});

// ---------- 操作 ----------

/** 輸入框或選單。外面的一整組也有同樣的名稱，不算。 */
export const control = (app, label) => app.getByLabel(label, { exact: true }).and(app.locator('input, select'));

const byName = (app, name) => app.locator('button, a, [role=tab], label, select').filter({ hasText: name });

/** 先找整個按鈕就是這幾個字的，再找裡面有一段是這幾個字的，最後才找有包含的。 */
async function findButton(app, name) {
  const ways = [
    app
      .getByRole('button', { name, exact: true })
      .or(app.getByRole('tab', { name, exact: true }))
      .or(app.getByRole('link', { name, exact: true })),
    app.locator('button').filter({ has: app.getByText(name, { exact: true }) }),
    byName(app, name)
  ];
  for (const way of ways) if (await way.count()) return way.first();
  return app.getByRole('button', { name }).first();
}

async function press(app, name) {
  await (await findButton(app, name)).click();
  await settle(app);
}

When('點「{}」', function (name) {
  return press(this.app, name);
});

When('問的都選只存在手機', async function () {
  await press(this.app, '繼續');
  await press(this.app, '只存在手機');
});

When('長按「{}」', async function (name) {
  const target = await findButton(this.app, name);
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  await this.app.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await this.app.mouse.down();
  await this.app.waitForTimeout(650);
  await this.app.mouse.up();
  await this.app.waitForTimeout(400);
});

When('按手機的返回鍵', async function () {
  await this.app.goBack();
  await settle(this.app);
});

When('在「{}」填 {string}', async function (label, text) {
  const field = control(this.app, label).first();
  await field.fill(text);
  await field.blur();
  await settle(this.app);
});

When('在「{}」選 {string}', async function (label, option) {
  await control(this.app, label).selectOption({ label: option });
  await settle(this.app);
});

When('把 {string} 打勾', async function (name) {
  await this.app.getByRole('checkbox', { name: `${name}完成了` }).click();
  await settle(this.app);
});

When('連點「{}」{int} 下', async function (name, times) {
  for (let i = 0; i < times; i++) await byName(this.app, name).first().click();
  await settle(this.app);
});

When('等 {float} 秒', async function (seconds) {
  await this.app.waitForTimeout(seconds * 1000);
});

// ---------- 看到什麼 ----------

const flat = text => text.replace(/\s+/g, ' ').trim();
const visibleText = async app => flat(await app.locator('body').innerText());

Then('看到「{}」', async function (text) {
  try {
    await this.app.waitForFunction(wanted => document.body.innerText.replace(/\s+/g, ' ').includes(wanted), flat(text), {
      polling: 50
    });
  } catch {
    assert.fail(`畫面上沒有「${text}」：\n${await visibleText(this.app)}`);
  }
});

Then('沒有看到「{}」', async function (text) {
  await settle(this.app);
  const shown = await visibleText(this.app);
  assert.ok(!shown.includes(flat(text)), `畫面上不應該有「${text}」：\n${shown}`);
});

Then('在「{}」這一頁', async function (title) {
  await this.app
    .waitForFunction(wanted => document.querySelector('header h1')?.innerText === wanted, title, { polling: 50 })
    .catch(() => {});
  assert.equal(await this.app.locator('header h1').innerText(), title);
});

Then('下面選的是「{}」', async function (name) {
  assert.equal(await this.app.locator('nav [aria-current=page]').innerText(), name);
});

Then('沒有按鈕叫「{}」', async function (name) {
  assert.equal(await this.app.getByRole('button').filter({ hasText: name }).count(), 0);
});

Then('「{}」裡是 {string}', async function (label, value) {
  assert.equal(await control(this.app, label).first().inputValue(), value);
});

Then('「{}」是選起來的', async function (name) {
  const button = this.app.locator('[aria-pressed=true], [aria-checked=true], [aria-selected=true]').filter({ hasText: name });
  assert.ok(await button.count(), `「${name}」沒有選起來`);
});

Then('「{}」是勾起來的', async function (name) {
  assert.equal(await this.app.getByRole('checkbox', { name, exact: true }).getAttribute('aria-checked'), 'true');
});

Then('沒有任何可以打勾的地方', async function () {
  assert.equal(await this.app.getByRole('checkbox').count(), 0);
});

/** 看得到的文字裡，選得起來的有哪些。輸入框本來就要能選。 */
const selectableTexts = app =>
  app.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found = [];
    while (walker.nextNode()) {
      const { parentElement: parent, textContent } = walker.currentNode;
      const text = textContent.trim();
      if (!text || !parent.getClientRects().length || parent.closest('script, style, option')) continue;
      const style = getComputedStyle(parent);
      if ((style.userSelect || style.webkitUserSelect) !== 'none')
        found.push({ text, isMeant: Boolean(parent.closest('.copyable, header > h1, .error, pre')) });
    }
    return found;
  });

Then('長按選不到文字', async function () {
  await settle(this.app);
  const texts = await selectableTexts(this.app);
  assert.deepEqual(
    texts.filter(({ isMeant }) => !isMeant).map(({ text }) => text),
    []
  );
});

Then('「{}」可以選起來複製', async function (wanted) {
  const texts = await selectableTexts(this.app);
  assert.ok(
    texts.some(({ text }) => text === wanted),
    `選不到「${wanted}」：${texts.map(({ text }) => text).join('、')}`
  );
});

/** 每一頁都不能左右捲動，按鈕也不能小到按不到。 */
Then('畫面沒有超出去', async function () {
  const problems = await this.app.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const isShown = element => element.getClientRects().length > 0;
    const wide = [...document.querySelectorAll('#app *')]
      .filter(
        element => isShown(element) && !element.closest('.days, svg, pre') && element.getBoundingClientRect().right > width + 1
      )
      .map(element => `超出去：${element.className || element.tagName} ${element.textContent.slice(0, 20)}`);
    const small = [...document.querySelectorAll('button, a')]
      .filter(element => isShown(element) && element.getBoundingClientRect().height < 40)
      .map(element => `太小：${element.textContent.slice(0, 20)}`);
    return [...wide, ...small];
  });
  assert.deepEqual(problems, []);
});
