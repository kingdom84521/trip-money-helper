import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import { bundleLedger } from '../../tools/bundle-ledger.js';

/** 假的試算表和 Apps Script 環境，裡面跑的是合併好、真的會貼上去的那一份帳本。 */
const TEMPLATE = new URL('../../frontend/public/templates/new-trip.json', import.meta.url);

// 大阪那一份試算表的「程式碼.gs」只在試算表裡，這裡只放帳本會用到的欄位位置
const OSAKA_CODE = `
  const EXPENSE = { SHEET: '消費紀錄', FIRST_ROW: 4, DATE: 1, ITEM: 2, TYPE: 3, AMOUNT: 4, CURRENCY: 5, PAY: 6, RATE: 7, PAYER: 10, MEMBER: 11, EXTRA: 16, PROOF: 31 };
  const REPAY = { SHEET: '分帳', FIRST_ROW: 11, DATE: 1, FROM: 2, TO: 3, AMOUNT: 4, CURRENCY: 5, RATE: 6, PROOF: 11 };
  const SETTLE = { SHEET: '分帳', FIRST_ROW: 3, LAST_ROW: 7, NAME: 1, FROM: 8, TO: 9, TWD: 10, JPY: 11, PART: 12, PAID_JPY: 13, PAID_TWD: 14 };
  const MEMBER_COUNT = 5;`;

export function fakeAppsScript(bankRows, { names = ['小明', '小華'], ledger = 'new-trip' } = {}) {
  const books = { sheets: [], props: {}, cache: {}, fetched: [], geocoded: [], map: {} };
  const day = d => d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  const store = v => {
    // 試算表會把像日期的文字變成日期，單引號開頭的保持文字
    if (typeof v !== 'string') return v;
    if (v.startsWith("'")) return v.slice(1);
    if (v.startsWith('=')) throw new Error('寫入了公式：' + v);
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(v);
    return m ? new Date(m[1], m[2] - 1, m[3]) : v;
  };
  class Range {
    constructor(sheet, r, c, h = 1, w = 1) {
      Object.assign(this, { sheet, r, c, h, w });
      if (r < 1 || c < 1 || h < 1 || w < 1) throw new Error('範圍錯誤');
    }
    getValues() {
      return Array.from({ length: this.h }, (_, i) =>
        Array.from({ length: this.w }, (_, j) => (this.sheet.data[this.r - 1 + i] || [])[this.c - 1 + j] ?? '')
      );
    }
    getCell(r, c) {
      return new Range(this.sheet, this.r + r - 1, this.c + c - 1);
    }
    getValue() {
      return this.getValues()[0][0];
    }
    getFormulas() {
      return this.getValues().map(row => row.map(() => ''));
    }
    getDisplayValues() {
      return this.getValues().map(r => r.map(String));
    }
    setValues(v) {
      assert.equal(v.length, this.h);
      v.forEach((row, i) => {
        assert.equal(row.length, this.w);
        row.forEach((x, j) => this.put(i, j, store(x)));
      });
      return this;
    }
    setValue(v) {
      return this.setValues([[v]]);
    }
    setFormula() {
      this.put(0, 0, 0.2);
      return this;
    }
    put(i, j, v) {
      const y = this.r - 1 + i;
      assert(y < this.sheet.max, '超過最後一列');
      while (this.sheet.data.length <= y) this.sheet.data.push([]);
      this.sheet.data[y][this.c - 1 + j] = v;
    }
    clearContent() {
      for (let i = 0; i < this.h; i++)
        for (let j = 0; j < this.w; j++)
          if (this.sheet.data[this.r - 1 + i]) this.sheet.data[this.r - 1 + i][this.c - 1 + j] = '';
      return this;
    }
    getSheet() {
      return this.sheet;
    }
    getRow() {
      return this.r;
    }
    getColumn() {
      return this.c;
    }
  }
  ['setFontWeight', 'setBackground', 'setFontColor', 'setDataValidation', 'setNote'].forEach(f => {
    Range.prototype[f] = function () {
      return this;
    };
  });
  class Sheet {
    constructor(name) {
      this.name = name;
      this.data = [];
      this.max = 1000;
    }
    getName() {
      return this.name;
    }
    getRange(r, c, h, w) {
      return typeof r === 'string' ? new Range(this, 2, r.charCodeAt(0) - 64, 999, 1) : new Range(this, r, c, h, w);
    }
    filled() {
      return this.data.map((r, i) => (r.some(v => v !== '' && v !== undefined) ? i + 1 : 0));
    }
    getLastRow() {
      return Math.max(0, ...this.filled());
    }
    getLastColumn() {
      return Math.max(1, ...this.data.map(r => r.reduce((m, v, i) => (v !== '' && v !== undefined ? i + 1 : m), 0)));
    }
    getDataRange() {
      return new Range(this, 1, 1, Math.max(1, this.getLastRow()), this.getLastColumn());
    }
    getMaxRows() {
      return this.max;
    }
    insertRowsAfter(_, n) {
      this.max += n;
    }
    insertRowAfter() {
      this.max++;
    }
    deleteRow(n) {
      this.data.splice(n - 1, 1);
      this.max--;
    }
    setFrozenRows() {}
    hideSheet() {
      this.hidden = true;
    }
    setColumnWidth() {
      return this;
    }
  }
  const book = {
    getName: () => '測試旅行',
    getSpreadsheetTimeZone: () => 'Asia/Taipei',
    getNumSheets: () => books.sheets.length,
    getSheetByName: n => books.sheets.find(s => s.name === n) || null,
    insertSheet: n => {
      const s = new Sheet(n);
      books.sheets.push(s);
      return s;
    }
  };
  const rule = new Proxy({}, { get: (_, k) => (k === 'build' ? () => ({}) : () => rule) });
  const bytes = b => Array.from(b, x => (x > 127 ? x - 256 : x)),
    buffer = a => Buffer.from(a.map(x => x & 255));
  const api = {
    console: { log() {}, error() {} },
    Maps: {
      newGeocoder: () => ({
        setLanguage() {
          return this;
        },
        geocode: query => {
          books.geocoded.push(query);
          const at = books.map[query];
          return at ? { status: 'OK', results: [{ geometry: { location: at } }] } : { status: 'ZERO_RESULTS' };
        }
      })
    },
    SpreadsheetApp: { getActive: () => book, flush() {}, newDataValidation: () => rule },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => books.props[k] ?? null,
        setProperty: (k, v) => {
          books.props[k] = v;
        },
        setProperties: o => Object.assign(books.props, o),
        getProperties: () => ({ ...books.props }),
        deleteProperty: k => {
          delete books.props[k];
        }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => books.cache[k] ?? null,
        put: (k, v) => {
          books.cache[k] = v;
        }
      })
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
    UrlFetchApp: {
      getRequest() {},
      fetch: u => {
        books.fetched.push(u);
        if (u.endsWith('templates/new-trip.json')) return { getContentText: () => fs.readFileSync(TEMPLATE, 'utf8') };
        if (!bankRows) throw new Error('連不上');
        return { getContentText: () => JSON.stringify({ data: bankRows }) };
      },
      fetchAll: rs =>
        rs.map(r => {
          books.fetched.push(r.url);
          return { getResponseCode: () => 201 };
        })
    },
    Utilities: {
      DigestAlgorithm: {},
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, _, f) =>
        f === 'yyyy-MM-dd'
          ? day(d)
              .split('/')
              .map(n => n.padStart(2, '0'))
              .join('-')
          : day(d),
      newBlob: t => ({ getBytes: () => bytes(Buffer.from(t)) }),
      computeDigest: (_, b) => bytes(crypto.createHash('sha256').update(buffer(b)).digest()),
      computeHmacSha256Signature: (v, k) => bytes(crypto.createHmac('sha256', buffer(k)).update(buffer(v)).digest()),
      base64EncodeWebSafe: b => buffer(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: t => bytes(Buffer.from(t, 'base64url'))
    }
  };
  const context = vm.createContext(api);
  const isOsaka = ledger === 'osaka-kyoto';
  if (isOsaka) ['消費紀錄', '付款紀錄', '分帳'].forEach(n => book.insertSheet(n));
  vm.runInContext(
    (isOsaka ? OSAKA_CODE : '') +
      bundleLedger(ledger) +
      (isOsaka
        ? ''
        : '\n;this.X = { onEdit, bankRate_, NEED: [[BOOK.SETTING, Object.values(BOOK.LISTS)], [BOOK.EXPENSE, EXPENSE_HEADERS], [BOOK.PAID, PAID_HEADERS], [BOOK.REPAY, REPAY_HEADERS], [BOOK.PLAN, PLAN_HEADERS]] };'),
    context
  );
  context.setUpWebsite();
  const [memberSheet, firstMember] = isOsaka ? ['分帳', 3] : ['分帳設定', 2];
  names.forEach((name, i) =>
    book
      .getSheetByName(memberSheet)
      .getRange(firstMember + i, 1)
      .setValue(name)
  );
  const key = books.props.website_key;
  let id = 0;
  const post = (name, ...args) => {
    const r = context.doPost({ postData: { contents: JSON.stringify({ key, name, args }) } });
    if (r.error) throw new Error(r.error);
    return r.value;
  };
  return {
    books,
    book,
    context,
    post,
    key,
    sheet: n => book.getSheetByName(n),
    set(r, c, v) {
      const s = book.getSheetByName('分帳設定'),
        range = s.getRange(r, c),
        oldValue = range.getValue();
      range.setValue(v);
      context.X.onEdit({ range, oldValue, value: v });
    },
    spend: x =>
      post('webSaveExpense', 'e' + ++id, { type: '餐飲', pay: '現金', date: '2027-02-21', currency: '日圓', item: '晚餐', ...x }),
    give: x => post('webSaveRepayment', 'r' + ++id, { method: '現金', date: '2027-02-21', currency: '日圓', by: x.from, ...x }),
    ungive: x => post('webUndoRepayment', 'v' + ++id, { by: x.from, ...x })
  };
}
