import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { After, Given, When } from '@cucumber/cucumber';
import { startServer } from '../support/app.js';
import { settle } from './app.steps.js';

const LEGACY_COMMIT = '0a33dd8'; // 改版以前最後一版

/** 裝好的 app 會有 service worker，等它準備好才算裝好。 */
async function openInstalled(world, address = '') {
  const { app, phone } = world;
  await app.goto(phone.url + address);
  await app.evaluate(() => navigator.serviceWorker.ready);
  await app.waitForFunction(() => navigator.serviceWorker.controller, null, { polling: 50 });
  await app.locator('header').first().waitFor();
  await settle(app);
}

Given('我打開裝好的 app', async function () {
  await this.usePhone('我', { seed: { ...this.draft.window.localStorage }, serviceWorkers: 'allow' });
  await openInstalled(this, `?s=${this.trip.id}`);
});

function extractLegacy() {
  const folder = mkdtempSync(join(tmpdir(), 'legacy-'));
  const archive = execFileSync('git', ['archive', LEGACY_COMMIT], { maxBuffer: 1e8 });
  execFileSync('tar', ['-x', '-C', folder], { input: archive });
  return folder;
}

/** 在舊版裡面跑，用舊版自己的程式存資料。 */
function recordInLegacy() {
  /* global addTrip, put, newRecord, putBuy, mark, trip:writable, data:writable, stateOf */
  trip = addTrip({ id: 'solo-old', title: '大阪' }, [
    { name: '日圓', unit: '日圓', digits: 0, code: 'JPY' },
    { name: '台幣', unit: '元', digits: 0, code: 'TWD' }
  ]);
  const step = {
    time: '09:00',
    label: '飯店',
    name: '飯店',
    kind: 'stop',
    stay: 0,
    way: '',
    min: null,
    note: '',
    rain: '',
    map: '',
    info: ''
  };
  localStorage.setItem(
    'split_state_solo-old',
    JSON.stringify({ ...stateOf(trip), plan: [{ date: '2027-02-23', steps: [step] }] })
  );
  data = stateOf(trip);
  put({ ...newRecord(), item: '拉麵', amount: '1,200', type: '餐飲' });
  putBuy({
    id: 'old',
    trip: trip.id,
    kind: 'item',
    who: '小明',
    name: '餅乾',
    price: '7000',
    qty: '1',
    currency: '日圓',
    real: '',
    date: '',
    stop: ''
  });
  mark('2027-02-23', '飯店', '09:05');
  return data.title;
}

/** 有 service worker 的時候，Safari 的核心攔不住網路，會真的連到後端。這裡只測換版，所以別的網站都當作連不上。 */
const blockOtherSites = context =>
  context.addInitScript(() => {
    const { fetch } = window;
    window.fetch = (address, options) => {
      const { origin } = new URL(address.url ?? address, location.href);
      return origin === location.origin ? fetch(address, options) : Promise.reject(new TypeError('Failed to fetch'));
    };
  });

Given('手機上裝的是改版以前的 app，在「大阪」記過帳、打過勾、有要買的', async function () {
  this.site = await startServer(extractLegacy());
  await this.usePhone('我', { serviceWorkers: 'allow', url: this.site.url, prepare: blockOtherSites });
  await openInstalled(this);
  await this.app.evaluate(recordInLegacy);
});

/** 第一次還可能是舊的畫面，網站本來就是下一次打開才換。 */
When('網站換成新版，再打開一次', async function () {
  this.site.publish();
  await openInstalled(this);
});

After({ tags: '@worker' }, function () {
  this.site?.close();
});
