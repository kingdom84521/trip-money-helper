import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPhone } from '../support/test-backend.js';

const SHEET = /\/spreadsheets\/([^/:?]+)/;
const ANSWER_MS = 5;

/** 開團的人在等，所以能同時做的就同時做，能一次送的就一次送。 */
test('開團的時候，兩份試算表同時建，每個分頁一次就送完', async () => {
  const { api, services } = createPhone();
  await api.connection.connect();
  const { google } = services;
  const answer = google.handle.bind(google);
  const busy = new Map();
  const changes = {};
  let together = 0;
  google.handle = async (url, ...rest) => {
    const file = SHEET.exec(url)?.[1];
    if (!file) return answer(url, ...rest);
    if (url.endsWith(':batchUpdate')) changes[file] = (changes[file] ?? 0) + 1;
    busy.set(file, (busy.get(file) ?? 0) + 1);
    together = Math.max(together, [...busy.values()].filter(Boolean).length);
    await new Promise(resolve => setTimeout(resolve, ANSWER_MS));
    busy.set(file, busy.get(file) - 1);
    return answer(url, ...rest);
  };

  await api.trips.create({ title: '大阪', currency: { name: '日圓', code: 'JPY' } });

  assert.equal(together, 2);
  const PAGES = 3; // 花費、代購清單、代購對帳
  const OVERVIEW = 2; // 建總覽、圖表再給一次顏色
  assert.deepEqual(
    Object.values(changes).sort((a, b) => a - b),
    [1, PAGES + OVERVIEW]
  );
});

test('其中一份沒有建好，等另一份做完才再試，不會多建試算表', async () => {
  const { api, services } = createPhone();
  await api.connection.connect();
  const { google } = services;
  const answer = google.handle.bind(google);
  let isBroken = true;
  google.handle = async (url, method, body) => {
    if (isBroken && url.endsWith(':batchUpdate') && body.includes('行程')) {
      isBroken = false;
      return { status: 503, json: {} };
    }
    return answer(url, method, body);
  };
  await api.trips.create({ title: '大阪', currency: { name: '日圓', code: 'JPY' } });
  assert.equal(isBroken, false);
  assert.deepEqual(google.active.map(({ name }) => name).sort(), ['大阪', '大阪 我的花費']);
});
