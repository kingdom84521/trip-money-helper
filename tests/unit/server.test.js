import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Google } from '../../backend/server/src/google.js';
import { LEASE_MS, Seats } from '../../backend/server/src/seats.js';
import { SeatService } from '../../backend/personal/services/seat-service.js';
import { Trip } from '../../backend/server/src/trip.js';
import { Vault } from '../../backend/server/src/vault.js';

/** 後端在 Cloudflare 的那一部分：授權、試算表、一次一件事。Google 是假的。 */
const ENV = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', TOKEN_URL: 'https://token', SHEETS_URL: 'https://sheets' };

class FakeGoogle {
  names = [];
  refreshes = 0;
  isRevoked = false;
  seconds = 3600;

  fetch = async (url, { body } = {}) => {
    await new Promise(resolve => setTimeout(resolve, 1)); // 讓同時送的真的會交錯
    if (url === ENV.TOKEN_URL) return this.#token(Object.fromEntries(body));
    if (url === ENV.SHEETS_URL) return Response.json({ spreadsheetId: 'sheet-1' });
    if (url.includes(':append')) this.names.push(JSON.parse(body).values[0][0]);
    return Response.json({ values: this.names.map(name => [name]) });
  };

  #token({ grant_type: type, refresh_token: refreshToken }) {
    if (type === 'authorization_code') return Response.json({ access_token: 'a', refresh_token: 'r', expires_in: this.seconds });
    this.refreshes++;
    if (this.isRevoked || refreshToken !== 'r') return Response.json({ error: 'invalid_grant' }, { status: 400 });
    return Response.json({ access_token: 'b', expires_in: this.seconds });
  }
}

function setUp() {
  const service = new FakeGoogle();
  const stored = new Map();
  const storage = { get: async key => stored.get(key), put: async (key, value) => void stored.set(key, value) };
  const open = () => new Trip({ storage, google: new Google(ENV, service.fetch), vault: new Vault('secret') });
  return { service, stored, open };
}

const DETAILS = { code: 'c', title: '大阪', key: 'k' };

test('開團之後，別人加入就寫進試算表；後端重新啟動也還能用', async () => {
  const { service, open } = setUp();
  const trip = open();
  assert.deepEqual(await trip.create(DETAILS), { sheet: 'sheet-1' });
  assert.deepEqual(await trip.join('k', '阿德'), ['阿德']);
  assert.deepEqual(await open().join('k', '小美'), ['阿德', '小美']);
  assert.equal(service.refreshes, 1);
});

test('10 個人同時用一樣的名字加入，只有一個成功', async () => {
  const { service, open } = setUp();
  const trip = open();
  await trip.create(DETAILS);
  const answers = await Promise.allSettled(Array.from({ length: 10 }, () => trip.join('k', '阿德')));
  assert.equal(answers.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.deepEqual(service.names, ['阿德']);
});

test('授權加密過才存，通行碼不對就進不去', async () => {
  const { stored, open } = setUp();
  const trip = open();
  await trip.create(DETAILS);
  const { grant } = stored.get('trip');
  await assert.rejects(new Vault('別的密碼').unlock(grant));
  await assert.rejects(trip.members('x'), /網址不對/);
});

test('授權快過期就換新的；被取消了就說要重新連接', async () => {
  const { service, open } = setUp();
  service.seconds = 30;
  const trip = open();
  await trip.create(DETAILS);
  await trip.members('k');
  assert.equal(service.refreshes, 1);
  service.isRevoked = true;
  await assert.rejects(trip.members('k'), /重新連接 Google/);
});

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
