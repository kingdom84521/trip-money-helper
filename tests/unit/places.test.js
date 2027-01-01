import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PlaceBudget } from '../../backend/server/src/places/place-budget.js';
import { placeQuery } from '../../backend/server/src/places/place-query.js';
import { FakeSheet, openGroup } from '../support/fake-group.js';

/** 一起的團的地點：一加進行程就看 Google 地圖找不找得到，到了鎖定的那一天才問座標。 */
const MARKET = { lat: 34.6654, lng: 135.5063 };
const NARA = { lat: 34.6851, lng: 135.843 };
const RAMEN = { lat: 34.6687, lng: 135.5031 };
const DAY_MS = 86_400_000;

async function openPlanned() {
  const wishes = new FakeSheet('想去的餐廳');
  wishes.fill(1, [
    ['餐廳', '城市', '地圖連結'],
    ['一蘭', '大阪', '']
  ]);
  const g = await openGroup({ sheets: [wishes] }); // 現在是 2027-02-21
  g.places.known = { '黑門市場 大阪': MARKET, 奈良公園: NARA, '一蘭 大阪': RAMEN };
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('黑門市場 大阪')}`;
  const plan = g.sheet('分帳行程');
  plan.fill(2, [
    ['2027/2/22', '09:30', '黑門市場'],
    ['2027/2/22', '12:00', '沒有人知道的店'],
    ['2027/2/23', '09:00', '奈良公園']
  ]);
  plan.type(2, plan.column('地圖'), map);
  await g.load();
  return g;
}

test('還沒到那天，只找代號，找不到的會說，不問座標', async () => {
  const g = await openPlanned();
  const { plan } = await g.load();
  assert.deepEqual(g.places.searched.toSorted(), ['一蘭 大阪', '奈良公園', '沒有人知道的店', '黑門市場 大阪'].toSorted());
  assert.deepEqual(g.places.located, []);
  assert.deepEqual(
    plan[0].steps.map(step => Boolean(step.isUnknownPlace)),
    [false, true]
  );
});

test('到了鎖定的那一天才問那一天的座標，想去的清單在旅行第一天問，問過就不再問', async () => {
  const g = await openPlanned();
  await g.write('webLockDay', '2027-02-22', g.owner);
  g.wait(DAY_MS);
  const { locks, plan, places } = await g.load();
  assert.deepEqual(g.places.located.toSorted(), ['一蘭 大阪', '黑門市場 大阪'].toSorted());
  assert.deepEqual([locks['2027-02-22'].steps[0].position, plan[0].steps[0].position], [MARKET, MARKET]);
  assert.deepEqual(places, [{ name: '一蘭', position: RAMEN, isFromGoogle: true }]);
  g.restart();
  await g.load();
  assert.equal(g.places.located.length, 2);
  assert.equal(g.places.searched.length, 4);
});

test('沒有鎖定的那一天不問行程的座標', async () => {
  const g = await openPlanned();
  g.wait(DAY_MS);
  const { plan } = await g.load();
  assert.deepEqual(g.places.located, ['一蘭 大阪']);
  assert.equal(plan[0].steps[0].position, undefined);
});

test('座標存 30 天就刪掉，沒有人打開也會刪', async () => {
  const g = await openPlanned();
  await g.write('webLockDay', '2027-02-22', g.owner);
  g.wait(DAY_MS);
  await g.load();
  assert.match(JSON.stringify(g.storage.data.get('places')), /34\.6654/);
  g.restart();
  await g.ring();
  assert.doesNotMatch(JSON.stringify(g.storage.data.get('places')), /34\.66/);
});

test('免費的次數用完、或是 Google 地圖連不上，記帳和行程照常，好了再問', async () => {
  const g = await openPlanned();
  await g.write('webLockDay', '2027-02-22', g.owner);
  g.wait(DAY_MS);
  g.answers.lookups = 0;
  assert.equal((await g.load()).plan.length, 2);
  assert.deepEqual(g.places.located, []);
  g.answers.lookups = 100;
  g.places.isDown = true;
  assert.equal((await g.load()).locks['2027-02-22'].steps[0].position, undefined);
  g.places.isDown = false;
  assert.deepEqual((await g.load()).locks['2027-02-22'].steps[0].position, MARKET);
});

test('地圖網址裡的代號和座標直接用', () => {
  const url = 'https://www.google.com/maps/search/?api=1&query=Kuromon&query_place_id=ChIJabc';
  assert.deepEqual(placeQuery(url, '黑門市場'), { text: 'Kuromon', id: 'ChIJabc' });
  assert.deepEqual(placeQuery('https://www.google.com/maps/search/?api=1&query=34.5%2C135.5', '那裡').position, {
    lat: 34.5,
    lng: 135.5
  });
  assert.deepEqual(placeQuery('', '黑門市場'), { text: '黑門市場' });
  assert.deepEqual(placeQuery('不是網址', '黑門市場'), { text: '黑門市場' });
});

test('一個月的次數是整個網站一起算，過了月底重新算', async () => {
  const stored = new Map();
  const storage = { get: async key => stored.get(key), put: async (key, value) => void stored.set(key, value) };
  let now = Date.parse('2027-02-10T00:00:00Z');
  const budget = new PlaceBudget({ storage, limit: 10, now: () => now });
  assert.deepEqual([await budget.take(8), await budget.take(8), await budget.take(1)], [8, 2, 0]);
  now = Date.parse('2027-03-02T00:00:00Z');
  assert.equal(await budget.take(3), 3);
});
