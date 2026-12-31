// 測自動抓在哪一站花的。執行：node tests/stop.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), day = read('day.js');
const part = (from, to) => day.slice(day.indexOf(from), day.indexOf(to));
const steps = [
  { time: '08:00', name: '飯店', kind: 'home', min: 5 }, { time: '08:05', name: 'A站', kind: 'via', min: 10 }, { time: '08:15', name: 'B站', kind: 'via', min: 5 },
  { time: '08:20', name: '市場', kind: 'stop', stay: 1, min: 10 }, { time: '09:30', name: '水族館', kind: 'stop', stay: 2, min: 5 }, { time: '11:35', name: '飯店', kind: 'home', end: true }
];
const at = vm.createContext({ parsed: () => ({}), doneKey: () => '', opened: () => true, store: { set() {} }, trip: { id: 'x' }, data: { rides: [], plan: [{ date: 'd', steps }] }, today: () => 'd', nowMin: () => at.now });
vm.runInContext(read('pace.js') + part('function pointsOf', 'const usedAt') + part('function stopNow', '// 選哪一站') + ';this.stopNow = stopNow; this.set = (m, f) => { done = { x: { d: m } }; following = f || ""; };', at);
const where = (time, marks = {}, following) => { const [h, m] = time.split(':').map(Number); at.now = h * 60 + m; at.set(marks, following); return at.stopNow(); };
const test = (name, work) => { work(); console.log('通過：' + name); };

test('沒有打勾就看時間', () => {
  assert.deepEqual(['07:59', '08:00', '08:07', '08:20', '09:25', '09:30', '12:00'].map(t => where(t)), ['', '飯店', 'A站', '市場', '市場', '水族館', '飯店（第 2 次）']);
});
test('有在打勾，還沒打勾就是還在那裡', () => assert.equal(where('10:40', { 飯店: '08:00' }), '市場'));
test('打勾之後算在剛離開的那一站，到了下一站才換', () => {
  const marks = { 飯店: '08:00', 市場: '10:00' };
  assert.equal(where('10:05', marks), '市場'); assert.equal(where('10:10', marks), '水族館'); assert.equal(where('15:00', marks), '水族館');
});
test('提早離開也一樣', () => { const marks = { 市場: '08:40' }; assert.equal(where('08:45', marks), '市場'); assert.equal(where('08:50', marks), '水族館'); });
test('最後一站', () => assert.equal(where('13:00', { 水族館: '11:30' }), '飯店（第 2 次）'));
test('照現在重新排，就是還在那裡', () => assert.equal(where('09:00', {}, 'd'), '飯店'));
test('這天沒有行程', () => { at.today = () => 'e'; assert.equal(where('10:00'), ''); at.today = () => 'd'; });
