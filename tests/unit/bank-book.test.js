// 台灣銀行的匯率：全部的團共用一份，查過的存下來，查不到的時候用最近一個營業日的。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BankBook } from '../../backend/server/src/ledger/rates/bank-book.js';

const MINUTE = 60_000;
const THURSDAY = { date: '2026-12-31', cash_sell: 0.2072, spot_sell: 0.2057 };
const MONDAY = { date: '2027-01-04', cash_sell: 0.21, spot_sell: 0.208 };

function openBook(rows = [THURSDAY]) {
  const data = new Map();
  const bank = { rows, asked: 0, isBlocked: false, now: 0 };
  const storage = { get: async key => structuredClone(data.get(key)), put: async (key, value) => void data.set(key, value) };
  const fetch = async url => {
    bank.asked++;
    if (bank.isBlocked) return Response.json({ msg: 'Requests reach the upper limit', status: 402 }, { status: 402 });
    const end = new URL(url).searchParams.get('end_date');
    return Response.json({ data: bank.rows.filter(({ date }) => date <= end) });
  };
  const create = () => new BankBook({ fetch, storage, now: () => bank.now });
  return { bank, create, book: create() };
}

test('假日用上一個營業日的；一小時內不會再問，重新啟動也記得', async () => {
  const { bank, book, create } = openBook();
  assert.equal((await book.rowFor('JPY', '2027-01-02')).date, '2026-12-31');
  assert.equal((await create().rowFor('JPY', '2027-01-02')).date, '2026-12-31');
  assert.equal(bank.asked, 1);
  bank.now += 61 * MINUTE;
  await book.rowFor('JPY', '2027-01-02');
  assert.equal(bank.asked, 2);
});

test('那一天的已經有了，就不用再問', async () => {
  const { bank, book } = openBook();
  await book.rowFor('JPY', '2026-12-31');
  bank.now += 9999 * MINUTE;
  assert.equal((await book.rowFor('JPY', '2026-12-31')).cash_sell, 0.2072);
  assert.equal(bank.asked, 1);
});

test('好幾團同時問同一天，只問一次', async () => {
  const { bank, book } = openBook();
  await Promise.all([1, 2, 3].map(() => book.rowFor('JPY', '2027-01-02')));
  assert.equal(bank.asked, 1);
});

test('被擋住的時候用之前查到的，過十分鐘才再問；太久以前的不用', async () => {
  const { bank, book } = openBook([THURSDAY, MONDAY]);
  await book.rowFor('JPY', '2027-01-02');
  bank.isBlocked = true;
  assert.equal((await book.rowFor('JPY', '2027-01-05')).date, '2026-12-31');
  await book.rowFor('JPY', '2027-01-05');
  assert.equal(await book.rowFor('USD', '2027-01-05'), null);
  assert.equal(await book.rowFor('JPY', '2027-03-01'), null);
  assert.equal(bank.asked, 2);
  bank.isBlocked = false;
  bank.now += 11 * MINUTE;
  assert.equal((await book.rowFor('JPY', '2027-01-05')).date, '2027-01-04');
});

test('後來才問以前的日子，不會用到之後的匯率', async () => {
  const { bank, book } = openBook([{ ...THURSDAY, date: '2026-12-01' }, MONDAY]);
  await book.rowFor('JPY', '2027-01-04');
  assert.equal((await book.rowFor('JPY', '2026-12-02')).date, '2026-12-01');
  assert.equal(bank.asked, 2);
});
