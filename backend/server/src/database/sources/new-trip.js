import { RequestError } from '../../errors.js';
import { Table } from '../../sheets/table.js';
import { planTab, readPlan, readRides } from './new-trip-itinerary.js';
import { HEADERS, TAB } from './new-trip-layout.js';
import { readSetting } from './new-trip-setting.js';
import { readWishes } from './wishes.js';

function tableOf(workbook, tab) {
  const sheet = workbook.sheet(tab);
  if (!sheet) throw new RequestError(`試算表少了「${tab}」分頁，請把它加回來，或從「版本記錄」復原。`);
  return new Table(sheet, HEADERS[tab] ?? HEADERS[TAB.PLAN]);
}

/** 新的旅行，大家自己填的分頁。 */
export const newTripSources = {
  plan_days(workbook) {
    const tab = planTab(workbook);
    return workbook.has(tab) ? readPlan(tableOf(workbook, tab)) : [];
  },
  rides: workbook => (workbook.has(TAB.RIDES) ? readRides(tableOf(workbook, TAB.RIDES)) : []),
  wishes: readWishes,
  settings: workbook => [readSetting(tableOf(workbook, TAB.SETTING))],
  debts: () => [], // 誰欠誰由程式算
  bank_days: () => [] // 匯率直接問台灣銀行
};
