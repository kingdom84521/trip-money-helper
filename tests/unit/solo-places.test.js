import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPhone } from '../support/test-backend.js';

/** 「只有我」的團的地點，手機請後端問 Google 地圖，問過的自己留著。 */
const TODAY = '2027-02-23';
const MARKET = { lat: 34.6654, lng: 135.5063 };

async function openPlanned() {
  const phone = createPhone();
  const { api, services } = phone;
  services.places.known = { 黑門市場: MARKET };
  await api.connection.connect();
  const trip = await api.trips.create({ title: '大阪', currency: { name: '日圓', code: 'JPY' } });
  const tab = services.google.active.flatMap(file => file.tabs).find(({ title }) => title === '行程');
  const at = name => tab.rows[0].indexOf(name);
  [
    ['黑門市場', ''],
    ['沒有人知道的店', ''],
    ['自己填座標的店', '34.5,135.5']
  ].forEach(([name, position], i) => {
    tab.put(i + 1, at('日期'), '2027/2/23');
    tab.put(i + 1, at('地點'), name);
    tab.put(i + 1, at('座標'), position);
  });
  await api.sync.sync(trip);
  const stored = () => JSON.parse(phone.window.localStorage.split_places ?? '{}');
  return { phone, services, trip, stored, steps: () => phone.api.itinerary.steps(trip.id, TODAY) };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('還沒鎖定只看找不找得到，鎖定今天才問座標，每個地點只問一次', async () => {
  const { phone, services, trip, steps } = await openPlanned();
  const { planLocks } = phone.api;
  await planLocks.findPlaces(trip.id);
  await planLocks.findPlaces(trip.id);
  assert.deepEqual([services.places.searched, services.places.located], [['黑門市場', '沒有人知道的店'], []]);
  assert.deepEqual(
    steps().map(step => [step.position, step.isUnknownPlace]),
    [
      [null, undefined],
      [null, true],
      [{ lat: 34.5, lng: 135.5 }, undefined]
    ]
  );
  await planLocks.lock(trip.id, TODAY);
  await settle();
  await planLocks.findPlaces(trip.id);
  assert.deepEqual([steps()[0].position, services.places.located], [MARKET, ['黑門市場']]);
  assert.equal(planLocks.change(trip.id, TODAY), null); // 查到位置不算行程改過
});

test('手機裡的座標 30 天就刪掉', async () => {
  const { phone, trip, stored } = await openPlanned();
  await phone.api.planLocks.lock(trip.id, TODAY);
  await settle();
  assert.match(JSON.stringify(stored()), /34\.6654/);
  phone.setTime('2027-03-26T10:00:00');
  await phone.api.planLocks.findPlaces(trip.id);
  assert.doesNotMatch(JSON.stringify(stored()), /34\.6654/);
});

test('Google 地圖連不上，十分鐘後才再問', async () => {
  const { phone, services, trip, steps } = await openPlanned();
  services.places.isDown = true;
  await phone.api.planLocks.findPlaces(trip.id);
  services.places.isDown = false;
  await phone.api.planLocks.findPlaces(trip.id);
  assert.deepEqual(services.places.searched, []);
  phone.setTime('2027-02-23T10:23:00');
  await phone.api.planLocks.findPlaces(trip.id);
  assert.equal(steps()[1].isUnknownPlace, true);
});
