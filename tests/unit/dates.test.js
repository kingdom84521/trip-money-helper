import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toClock } from '../../backend/common/dates.js';
import { schedule } from '../../backend/personal/domain/itinerary.js';

test('不是整數的分鐘，四捨五入到下一個小時也要進位', () => {
  assert.equal(toClock(659.6), '11:00');
  assert.equal(toClock(659.4), '10:59');
  assert.equal(toClock(1439.8), '00:00');
});

test('待幾小時填小數的時候，算出來的時間還是整數的分鐘', () => {
  const steps = [
    { key: '甲', name: '甲', kind: 'stop', time: '09:00', stay: 0.33, min: 5 },
    { key: '乙', name: '乙', kind: 'stop', time: '09:25', stay: 0, min: null }
  ];
  const [first, second] = schedule({ date: '2027-02-23', steps, marks: {}, now: null, rides: [] });
  assert.deepEqual([first.leave, second.at], [560, 565]);
});
