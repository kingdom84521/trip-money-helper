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

test('沒有在用這一種的人不佔位子，只看還進不進得去', () => {
  const seats = new Seats({ limit: 1, now: () => 0 });
  assert.equal(seats.look('甲').isAllowed, true);
  seats.take('乙');
  assert.equal(seats.look('甲').isAllowed, false);
  assert.equal(seats.look('乙').isAllowed, true); // 換成別種用法，位子就讓出來
});

const OPEN = { isAllowed: true, isCrowded: false };
const SOLO = { id: '檳城', solo: true };
const GROUP = { id: '大阪' };

function phone({ isConnected = true } = {}) {
  const asked = [];
  const clock = { now: 0 };
  const service = new SeatService({
    gateway: { take: async request => (asked.push([request.using, request.isInside]), { solo: OPEN, group: OPEN }) },
    database: { readText: () => 'id', writeText() {} },
    account: { isConnected },
    now: () => clock.now,
    createId: () => 'id'
  });
  return { asked, clock, service };
}

test('手機離開太久，就要重新排隊；換成另一種團也是', async () => {
  const { asked, clock, service } = phone();
  await service.take(SOLO);
  clock.now = LEASE_MS - 1;
  await service.take(SOLO);
  await service.take(GROUP);
  clock.now = LEASE_MS * 3;
  await service.take(GROUP);
  assert.deepEqual(asked, [
    ['solo', false],
    ['solo', true],
    ['group', false],
    ['group', false]
  ]);
});

test('只存在手機的團，和沒有打開任何一團的時候，不佔位子', async () => {
  const { asked, service } = phone({ isConnected: false });
  await service.take(SOLO);
  await service.take(null);
  assert.deepEqual(asked, [
    ['', false],
    ['', true]
  ]);
});
