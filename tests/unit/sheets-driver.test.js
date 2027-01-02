// 用 ORM 讀寫試算表裡的資料表：關聯、修改、刪除，最後都寫在對的格子。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../../backend/server/src/database/open-database.js';
import { columnsOf } from '../../backend/server/src/database/data-table.js';
import { Expense, Member, Payment, RECORDS, Share } from '../../backend/server/src/models/records.js';
import { Workbook } from '../../backend/server/src/sheets/workbook.js';

const text = value => ({ value, text: String(value), link: '' });
const tableSheet = ({ meta }, i) => ({
  id: i + 1,
  title: meta.tableName,
  rowCount: 100,
  rows: [columnsOf(meta).map(({ header }) => text(header))]
});
const open = () => {
  const workbook = new Workbook({ title: '測試', sheets: RECORDS.map(schema => schema.init()).map(tableSheet) });
  return { workbook, em: openDatabase({ workbook }).em };
};
const dinner = { place: 2, date: '2027-02-21', item: '晚餐', type: '餐飲', amount: 1000, currency: '日圓', pay: '現金' };

async function withDinner() {
  const db = open();
  const em = db.em.fork();
  const [ming, hua] = ['小明', '小華'].map((name, i) => em.create(Member, { name, tag: `t${i}`, place: i + 2 }));
  const expense = em.create(Expense, { ...dinner, payer: ming });
  em.create(Share, { expense, member: ming });
  em.create(Share, { expense, member: hua, extra: 100, extraCurrency: '日圓' });
  await em.flush();
  return db;
}

const load = em => em.find(Expense, {}, { populate: ['payer', 'shares.member', 'payments.member'] });

test('存一筆消費，關聯的分攤和成員都接得回來', async () => {
  const db = await withDinner();
  const [expense] = await load(db.em.fork());
  assert.deepEqual([expense.id, expense.date, expense.payer.name, expense.rate], [1, '2027-02-21', '小明', null]);
  assert.deepEqual(
    expense.shares.getItems().map(({ member, extra }) => [member.name, extra]),
    [
      ['小明', null],
      ['小華', 100]
    ]
  );
  const sheet = db.workbook.sheet('資料_消費');
  assert.equal(sheet.lastRow, 2);
});

test('只改有變的欄位；刪掉消費，分攤和付款一起刪', async () => {
  const db = await withDinner();
  const em = db.em.fork();
  const [expense] = await load(em);
  db.workbook.takeEdits('m');
  expense.stop = '瀑布';
  await em.flush();
  assert.equal(db.workbook.takeEdits('m').length, 2); // 一格，加上這一次的代號
  em.create(Payment, { expense, member: expense.payer, place: 2, date: '2027-02-22', amount: 5, currency: '日圓', pay: '現金' });
  await em.flush();
  em.remove(expense);
  await em.flush();
  assert.deepEqual(
    ['資料_消費', '資料_分攤', '資料_付款', '資料_成員'].map(title => db.workbook.sheet(title).lastRow),
    [1, 1, 1, 3]
  );
});

test('預先編譯的程式跟 Model 一樣新；不一樣就要執行 npm run orm:compile', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'orm-'));
  execFileSync('npx', ['mikro-orm', 'compile', '--out', join(folder, 'compiled.js')], { stdio: 'ignore' });
  const saved = new URL('../../backend/server/src/database/compiled-functions.js', import.meta.url);
  assert.equal(readFileSync(saved, 'utf8'), readFileSync(join(folder, 'compiled.js'), 'utf8'));
});
