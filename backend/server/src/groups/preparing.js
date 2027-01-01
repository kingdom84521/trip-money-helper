import template from '../../../../frontend/public/templates/new-trip.json' with { type: 'json' };
import { TAB } from '../ledger/books/new-trip-layout.js';
import { templateRequests } from '../sheets/template.js';

const FIRST_SHEET_ID = 700_000_000; // 新分頁的代號由我們決定，要避開 Google 已經用掉的

/** 新的旅行要先建立記帳用的分頁。別種試算表已經做好了，不用建立。 */
export const preparing = (kind, currencies) => tabs =>
  kind === 'new-trip'
    ? templateRequests(template, {
        tabs,
        skip: tabs.includes(TAB.OWN_PLAN) ? [TAB.PLAN] : [], // 沿用「只有我」的時候的行程
        currencies,
        firstId: FIRST_SHEET_ID + Math.floor(Math.random() * 1_000_000) * 10
      })
    : [];
