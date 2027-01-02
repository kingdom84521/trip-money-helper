import template from '../../../../frontend/public/templates/new-trip.json' with { type: 'json' };
import { createTableRequests } from '../database/create-tables.js';
import { TAB } from '../database/sources/new-trip-layout.js';
import { templateRequests } from '../sheets/template.js';
import { RESULT } from '../views/result-view.js';

const FIRST_SHEET_ID = 700_000_000; // 新分頁的代號由我們決定，要避開 Google 已經用掉的
const TABLES_FROM = 50; // 資料表的代號排在看得到的分頁後面

const resultTable = { name: RESULT.TABLE, headers: RESULT.HEADERS };

/** 開團的時候要先建立的分頁：看不到的資料表，新的旅行還有大家看得到的。 */
export const preparing = (kind, currencies) => tabs => {
  const firstId = FIRST_SHEET_ID + Math.floor(Math.random() * 1_000_000) * 100;
  const isNew = kind === 'new-trip';
  const visible = isNew
    ? templateRequests(template, {
        tabs,
        skip: tabs.includes(TAB.OWN_PLAN) ? [TAB.PLAN] : [], // 沿用「只有我」的時候的行程
        currencies,
        firstId
      })
    : [];
  return [...visible, ...createTableRequests({ tabs, firstId: firstId + TABLES_FROM, others: isNew ? [resultTable] : [] })];
};
