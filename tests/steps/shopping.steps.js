import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { control, settle } from './app.steps.js';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

Given('已經先跟 {string} 收了錢', function (who) {
  this.draft.api.purchases.settleAccount(this.trip.id, who);
});

When('把第 {int} 個「{word}」打勾', async function (nth, name) {
  await this.app
    .getByRole('checkbox', { name })
    .nth(nth - 1)
    .click();
  await settle(this.app);
});

When('在第 {int} 個「{word}」填 {string}', async function (nth, label, text) {
  const field = control(this.app, label).nth(nth - 1);
  await field.fill(text);
  await field.blur();
});

Then('第 {int} 個「{word}」是 {string}', async function (nth, label, value) {
  assert.equal(
    await control(this.app, label)
      .nth(nth - 1)
      .inputValue(),
    value
  );
});

When('加一張圖片', async function () {
  const before = await this.app.locator('.shot').count();
  await this.app.locator('input[type=file]').setInputFiles({ name: 'cookie.png', mimeType: 'image/png', buffer: PIXEL });
  await this.app.locator('.shot').nth(before).waitFor();
});

Then('有 {int} 張圖片', async function (count) {
  await settle(this.app);
  assert.equal(await this.app.locator('.shot').count(), count);
  if (count)
    await this.app.waitForFunction(() => [...document.querySelectorAll('.shot')].every(image => image.naturalWidth > 0), null, {
      polling: 50
    });
});

/** 分享選單換成假的，看送出去的內容。 */
Then('傳出去的是', async function (text) {
  assert.equal(await this.app.evaluate(() => window.sharedText), text);
});
