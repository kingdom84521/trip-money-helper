// 測行程落後時的重新排。執行：node tests/pace.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const at = vm.createContext({ parsed: () => ({}), doneKey: () => '', opened: () => true, store: { set() {} }, trip: { id: 'x' }, setInterval() {}, document: {}, data: { rides: [] } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../pace.js'), 'utf8') + ';this.pace = pace; this.departures = departures;', at);
const min = t => { const [h, m] = t.split(':'); return h * 60 + Number(m); }, clock = n => n === null ? '' : String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
const steps = [
  { time: '08:00', name: '飯店', kind: 'home', min: 5 },
  { time: '08:05', name: 'A站', kind: 'via', to: 'B站', min: 10 },
  { time: '08:15', name: 'B站', kind: 'via', min: 5 },
  { time: '08:20', name: '市場', kind: 'stop', stay: 1, min: 10 },
  { time: '09:30', name: '休息', kind: 'home', stay: 1, rest: true, min: 5 },
  { time: '10:35', name: '水族館', kind: 'stop', stay: 2, min: 5 },
  { time: '12:40', name: '飯店（2）', kind: 'home', end: true }
];
at.data.rides = [{ date: 'd', from: 'A站', to: 'B站', type: '普通', min: 10, times: '8:05 25 45|9:05' }, { date: 'd', from: 'A站', to: 'B站', type: '急行', min: 4, times: '8:28' }];
const run = (marks, now) => at.pace('d', steps, marks, now ? min(now) : null), times = r => r.map(t => clock(t.at)).join(' ');
const test = (name, work) => { work(); console.log('通過：' + name); };

test('沒有落後就跟原本一樣', () => {
  assert.equal(times(run({})), steps.map(s => s.time).join(' '));
  assert.equal(times(run({}, '07:30')), steps.map(s => s.time).join(' '));
});
test('晚出門：搭下一班，休息縮短，後面就準時', () => {
  const r = run({ 飯店: '08:15' });
  assert.equal(clock(r[1].ride.dep), '08:28'); assert.equal(clock(r[1].ride.arr), '08:32'); assert.deepEqual([...r[1].ride.later].map(clock), ['08:45', '09:05']); // 快車比較早到
  assert.equal(times(r), '08:00 08:20 08:32 08:37 09:47 10:35 12:40');
});
test('還沒打勾，照現在的時間往後排', () => {
  const r = run({ 飯店: '08:00' }, '10:40');
  assert.equal(clock(r[3].leave), '10:40'); assert.equal(times(r), '08:00 08:05 08:15 08:20 10:50 10:55 13:00');
});
test('提早完成也不會提早離開下一站；沒有車會說', () => {
  assert.equal(times(run({ 飯店: '08:00', 市場: '09:00' })), '08:00 08:05 08:15 08:20 09:10 10:35 12:40');
  const r = run({ 飯店: '09:10' }); assert(r[1].ride.none); assert.equal(times(r).trim(), '08:00 09:15');
});
test('不知道要走多久的行程，照原本的間隔往後移', () => {
  const plain = [{ time: '09:00', name: '甲', kind: 'stop' }, { time: '11:00', name: '乙', kind: 'stop' }, { time: '', name: '丙', kind: 'stop' }, { time: '15:00', name: '丁', kind: 'stop' }];
  assert.equal(times(at.pace('d', plain, {}, null)), '09:00 11:00  15:00');
  assert.equal(times(at.pace('d', plain, { 甲: '09:30' }, null)), '09:00 11:30  15:30');
});
