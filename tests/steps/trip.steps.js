import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import jsQR from 'jsqr';
import { control, LEDGER_ID, settle } from './app.steps.js';

const shareUrl = world => `https://example.com/?s=${LEDGER_ID}&k=${world.link.key}`;

When('貼上分享的網址', async function () {
  const label = (await control(this.app, '或是貼上網址').count()) ? '或是貼上網址' : '試算表給你的網址';
  await control(this.app, label).fill(shareUrl(this));
  await settle(this.app);
});

Given('同步到我的試算表', async function () {
  assert.equal(await this.draft.api.sync.sync(this.trip), true);
});

Given('我不是 contributor', function () {
  this.services.commits = [{ commit: { author: { email: 'someone@example.com' }, message: 'x' } }];
});

Given('我連接過 Google', async function () {
  await this.draft.api.connection.connect();
});

/** 真的把畫面上的 QR code 拍下來讀一次。 */
async function readCode(app) {
  const { data, width, height } = await app.evaluate(async () => {
    const svg = document.querySelector('.qr svg').cloneNode(true);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', 600);
    svg.setAttribute('height', 600);
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, 600, 600);
    pen.drawImage(image, 0, 0);
    return { data: [...pen.getImageData(0, 0, 600, 600).data], width: 600, height: 600 };
  });
  return jsQR(Uint8ClampedArray.from(data), width, height).data;
}

Then('畫面上的 QR code 是加入這一團的網址', async function () {
  const params = new URL(await readCode(this.app)).searchParams;
  assert.deepEqual([params.get('s'), params.get('k')], [LEDGER_ID, this.link.key]);
  assert.deepEqual([params.has('me'), params.has('p')], [false, false]);
});

When('用{word}掃那個 QR code', async function (phone) {
  const address = await readCode(this.app);
  await this.usePhone(phone);
  await this.app.goto(address);
  await this.app.locator('header').first().waitFor();
  await settle(this.app);
});

Given('試算表的程式還沒更新', function () {
  this.services.isLegacyLedger = true;
});

Then('試算表的名單是 {string}', function (names) {
  assert.equal(this.link.ledger.post('webLoad').names.join(' '), names);
});

Then('圓餅圖是 {string}', async function (label) {
  assert.equal(await this.app.locator('.pie svg').getAttribute('aria-label'), label);
});
