import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { Given, Then, When } from '@cucumber/cucumber';
import qrcode from 'qrcode-generator';
import { LEDGER_ID, settle } from './app.steps.js';

/** 測試用的瀏覽器收不到真的推播，所以手機的通知換成假的：登記、取消和送到試算表的內容還是真的。 */
function fakeNotice({ answer, keys }) {
  let subscription = null;
  const create = () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/test',
    toJSON: () => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      keys
    }),
    unsubscribe: async () => {
      subscription = null;
    }
  });
  const pushManager = {
    getSubscription: async () => subscription,
    subscribe: async () => {
      subscription = create();
      return subscription;
    }
  };
  const notification = { permission: 'default' };
  notification.requestPermission = async () => {
    notification.permission = answer;
    return answer;
  };
  Object.defineProperty(window, 'Notification', { value: notification });
  Object.defineProperty(window, 'PushManager', { value: class {} });
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { register: async () => ({ active: {}, pushManager }), addEventListener() {} }
  });
}

/** 真的手機會自己產生的金鑰。 */
function phoneKeys() {
  const pair = createECDH('prime256v1');
  pair.generateKeys();
  return { p256dh: pair.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') };
}

const prepare = (world, script, argument) => {
  world.prepare = context => context.addInitScript(script, argument);
};

Given('手機會答應通知', function () {
  prepare(this, fakeNotice, { answer: 'granted', keys: phoneKeys() });
});

Given('手機不會答應通知', function () {
  prepare(this, fakeNotice, { answer: 'denied', keys: phoneKeys() });
});

/** 相機換成一張畫著 QR code 的畫面。 */
function fakeCamera(rows) {
  const SIZE = 8;
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: (rows.length + 8) * SIZE,
      height: (rows.length + 8) * SIZE
    });
    const pen = canvas.getContext('2d');
    const paint = () => {
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#000';
      rows.forEach((row, y) =>
        [...row].forEach((cell, x) => cell === '1' && pen.fillRect((x + 4) * SIZE, (y + 4) * SIZE, SIZE, SIZE))
      );
    };
    paint();
    setInterval(paint, 100);
    return canvas.captureStream(10);
  };
}

Given('相機看到的是分享這一團的 QR code', function () {
  const code = qrcode(0, 'M');
  code.addData(`https://example.com/?s=${LEDGER_ID}&k=${this.link.key}`);
  code.make();
  const count = code.getModuleCount();
  const rows = Array.from({ length: count }, (_, y) =>
    Array.from({ length: count }, (__, x) => (code.isDark(y, x) ? '1' : '0')).join('')
  );
  prepare(this, fakeCamera, rows);
});

When('用 iPhone 的 Safari 打開分享的網址', async function () {
  const app = await this.usePhone('iPhone', {
    platform: 'iPhone',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  });
  await app.goto(`${this.phone.url}?s=${LEDGER_ID}&k=${this.link.key}`);
  await app.locator('header').waitFor();
  await settle(app);
});

const phonesOf = ({ link }, name) => {
  const { props } = link.ledger.books;
  const members = link.ledger.post('webLoad').names;
  return Object.values(props)
    .filter(value => String(value).startsWith('{"slot"'))
    .filter(value => members[JSON.parse(value).slot] === name);
};

Then('{string} 有登記手機', function (name) {
  assert.equal(phonesOf(this, name).length, 1);
});

Then('{string} 沒有登記手機', function (name) {
  assert.equal(phonesOf(this, name).length, 0);
});
