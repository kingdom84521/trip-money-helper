import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SeatService } from '../../backend/personal/services/seat-service.js';
import { LEASE_MS, Seats } from '../../backend/server/src/seats.js';

test('位子滿了就不能再進來；兩分鐘沒有消息，位子就空出來', () => {
  let now = 0;
  const seats = new Seats({ limit: 4, now: () => now });
  assert.deepEqual(seats.take('甲'), { isAllowed: true, isCrowded: false });
  assert.deepEqual(seats.take('乙'), { isAllowed: true, isCrowded: true });
  ['丙', '丁'].forEach(id => seats.take(id));
  assert.equal(seats.take('戊').isAllowed, false);
  assert.equal(seats.take('甲').isAllowed, true); // 本來就在裡面
  now = LEASE_MS - 1;
  seats.take('甲');
  now = LEASE_MS;
  assert.deepEqual(seats.take('戊'), { isAllowed: true, isCrowded: true }); // 只剩甲和戊
});

test('後端剛重新啟動，不記得誰在裡面，還在用的人也不會被趕出去', () => {
  const seats = new Seats({ limit: 1, now: () => 0 });
  seats.take('新來的');
  assert.equal(seats.take('本來就在用的', true).isAllowed, true);
});

test('手機離開太久，就要重新排隊', async () => {
  let now = 0;
  const asked = [];
  const gateway = { isUsed: true, take: async (id, isInside) => (asked.push(isInside), { isAllowed: true, isCrowded: false }) };
  const database = { readText: () => 'id', writeText() {} };
  const service = new SeatService({ gateway, database, now: () => now, createId: () => 'id' });
  await service.take();
  now = LEASE_MS - 1;
  await service.take();
  now = LEASE_MS * 2;
  await service.take();
  assert.deepEqual(asked, [false, true, false]);
});
