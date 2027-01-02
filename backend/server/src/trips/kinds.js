import { newTripSources } from '../database/sources/new-trip.js';
import { TAB } from '../database/sources/new-trip-layout.js';
import { osakaSources } from '../database/sources/osaka.js';
import { BANK, EXPENSE, PAID, PLAN, REPAY, SETTLE } from '../database/sources/osaka-layout.js';
import { WISH_TABS } from '../database/sources/wishes.js';
import { OsakaRates } from '../ledger/rates/osaka-rates.js';
import { TripRates } from '../ledger/rates/trip-rates.js';
import { Member, RECORDS } from '../models/records.js';
import { RESULT, saveResult, showResult } from '../views/result-view.js';
import { newTripView } from '../views/sheets/new-trip-view.js';
import { osakaView } from '../views/sheets/osaka-view.js';
import { importOsaka } from './import-osaka.js';

const WHOLE = '';
const HEADER_ONLY = '1:1'; // 只要知道欄位在哪裡，內容都在資料表
const wholeTabs = titles => Object.fromEntries(titles.map(title => [title, WHOLE]));
const DATA_TABS = wholeTabs(RECORDS.map(({ meta }) => meta.tableName));

/**
 * 每一種試算表不一樣的地方。
 *   tabs 要讀哪些分頁和範圍；sources 大家自己填的怎麼讀；view 資料怎麼顯示在看得到的分頁
 *   start 開團的時候要先放進資料表的；startTabs 是那時候才要讀的範圍
 *   hasFormulas 試算表自己有公式要重算，寫完要再讀一次
 */
export const KINDS = {
  'new-trip': {
    tabs: {
      ...DATA_TABS,
      ...wholeTabs([RESULT.TABLE, TAB.SETTING, TAB.PLAN, TAB.OWN_PLAN, TAB.RIDES, ...WISH_TABS]),
      [TAB.EXPENSE]: HEADER_ONLY,
      [TAB.PAID]: HEADER_ONLY,
      [TAB.REPAY]: HEADER_ONLY,
      [RESULT.TAB]: HEADER_ONLY
    },
    sources: newTripSources,
    view: newTripView,
    hasFormulas: false,
    createRates: bank => details => new TripRates({ ...details, bank }),
    async start({ workbook, em, members, createId }) {
      showResult(workbook);
      members.forEach((name, i) => em.create(Member, { name, tag: createId().slice(0, 12), place: i + 2 }));
      await em.flush();
    },
    publish: saveResult
  },
  'osaka-kyoto': {
    tabs: {
      ...DATA_TABS,
      ...wholeTabs([PLAN.TAB, PLAN.RIDES, ...WISH_TABS]),
      [EXPENSE.TAB]: HEADER_ONLY,
      [PAID.TAB]: HEADER_ONLY,
      [SETTLE.TAB]: `A1:Q${SETTLE.LAST_ROW}`,
      [BANK.TAB]: BANK.AREA
    },
    startTabs: wholeTabs([EXPENSE.TAB, PAID.TAB, REPAY.TAB]),
    sources: osakaSources,
    view: osakaView,
    hasFormulas: true,
    createRates: () => details => new OsakaRates(details),
    start: importOsaka,
    publish() {} // 它自己的公式會算
  }
};
