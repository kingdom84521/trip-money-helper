import assert from 'node:assert/strict';
import { Before, Given, Then, When } from '@cucumber/cucumber';
import { toClock, toMinutes } from '../../backend/common/dates.js';
import { currentStepKey, schedule, withKeys } from '../../backend/personal/domain/itinerary.js';

const DATE = '2027-02-23';
const NONE = '-';

Before({ tags: 'not @app' }, function () {
  Object.assign(this, { steps: [], rides: [], marks: {}, isFollowing: false });
});

const toStep = row => ({
  time: row['時間'],
  name: row['地點'],
  kind: row['種類'],
  stay: Number(row['待幾小時'] || 0),
  min: row['走幾分鐘'] ? Number(row['走幾分鐘']) : null,
  ...(row['搭車到'] && { to: row['搭車到'] }),
  ...(row['可以縮短'] && { rest: true }),
  ...(row['待到最後'] && { end: true })
});

Given('這天的行程是', function (table) {
  this.steps = withKeys(table.hashes().map(toStep));
});

Given('這天沒有行程', function () {
  this.steps = [];
});

Given('時刻表是', function (table) {
  this.rides = table.hashes().map(row => ({
    date: DATE,
    from: row['起站'],
    to: row['終站'],
    type: row['車種'],
    min: Number(row['幾分鐘']),
    times: row['班次']
  }));
});

Given('{string} 在 {string} 打勾', function (place, time) {
  this.marks[place] = time;
});

Given('已經按了照現在重新排', function () {
  this.isFollowing = true;
});

When('照原本的時間排', function () {
  this.times = schedule({ date: DATE, steps: this.steps, marks: this.marks, now: null, rides: this.rides });
});

When('照 {string} 重新排', function (now) {
  this.times = schedule({ date: DATE, steps: this.steps, marks: this.marks, now: toMinutes(now), rides: this.rides });
});

Then('每一站幾點到是 {string}', function (expected) {
  assert.equal(this.times.map(time => (time.at === null ? NONE : toClock(time.at))).join(' '), expected);
});

const rideFrom = (world, station) => world.times[world.steps.findIndex(step => step.name === station)].ride;

Then('從 {string} 搭 {string} 的車，{string} 到，下一班是 {string}', function (station, departure, arrival, later) {
  const ride = rideFrom(this, station);
  assert.deepEqual([toClock(ride.dep), toClock(ride.arr), ride.later.map(toClock).join(' ')], [departure, arrival, later]);
});

Then('從 {string} 已經沒有車了', function (station) {
  assert.equal(rideFrom(this, station).none, true);
});

Then('{string} 在 {string}', function (time, place) {
  const key = currentStepKey({
    date: DATE,
    steps: this.steps,
    marks: this.marks,
    now: toMinutes(time),
    rides: this.rides,
    isFollowing: this.isFollowing
  });
  assert.equal(key, place);
});
