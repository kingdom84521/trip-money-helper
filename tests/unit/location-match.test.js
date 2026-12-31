import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { distanceBetween, matchPlaces, PlaceSource } from '../../backend/personal/domain/location-match.js';

const HERE = { lat: 34.6655, lng: 135.5063 };
const METERS_PER_DEGREE = 111_195;
const north = meters => ({ lat: HERE.lat + meters / METERS_PER_DEGREE, lng: HERE.lng });
const stop = (key, meters, times = {}) => ({ key, name: key, source: PlaceSource.ITINERARY, position: north(meters), ...times });
const listed = (key, meters) => ({ key, name: key, source: PlaceSource.WISHLIST, position: north(meters) });
const match = (places, options = {}) => matchPlaces({ places, position: HERE, accuracy: 20, now: 10 * 60, ...options });

describe('用位置判斷在哪裡花的', () => {
  it('算得出兩點差幾公尺', () => {
    assert.ok(Math.abs(distanceBetween(HERE, north(500)) - 500) < 1);
  });

  it('選最近的那一站', () => {
    const { best, nearby } = match([stop('道頓堀', 650), stop('黑門市場', 40)]);
    assert.equal(best.key, '黑門市場');
    assert.deepEqual(
      nearby.map(place => place.key),
      ['黑門市場', '道頓堀']
    );
  });

  it('差不多近的時候，選時間最符合的', () => {
    const { best } = match([stop('早上的店', 30, { from: 480, to: 540 }), stop('現在的店', 60, { from: 570, to: 690 })]);
    assert.equal(best.key, '現在的店');
  });

  it('不在行程裡，但是想去的餐廳清單上有', () => {
    const { best } = match([stop('道頓堀', 650), listed('黑銀鮪魚', 25)]);
    assert.equal(best.key, '黑銀鮪魚');
  });

  it('行程和清單差不多近，先選正在行程時間內的', () => {
    const { best } = match([listed('黑銀鮪魚', 30), stop('黑門市場', 45, { from: 570, to: 690 })]);
    assert.equal(best.key, '黑門市場');
  });

  it('附近都沒有認得的點，就不硬塞一站', () => {
    assert.equal(match([stop('道頓堀', 650)]).best, null);
  });

  it('誤差太大就不採用', () => {
    const result = match([stop('黑門市場', 40)], { accuracy: 900 });
    assert.equal(result.reliable, false);
    assert.equal(result.best, null);
  });

  it('沒有座標的點不拿來比', () => {
    const { best, nearby } = match([{ key: '沒有座標', name: '沒有座標', source: PlaceSource.ITINERARY, position: null }]);
    assert.equal(best, null);
    assert.deepEqual(nearby, []);
  });
});
