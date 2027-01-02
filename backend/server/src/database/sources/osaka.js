import { RequestError } from '../../errors.js';
import { readDay } from '../../sheets/day.js';
import { readOsakaPlan, readOsakaRides } from './osaka-itinerary.js';
import { BANK, HOME, LOCAL, METHODS, PLAN, SETTLE, TYPES } from './osaka-layout.js';
import { readWishes } from './wishes.js';

const rowsFrom = (first, last) => Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);

function sheetOf(workbook, tab) {
  const sheet = workbook.sheet(tab);
  if (!sheet) throw new RequestError(`試算表少了「${tab}」分頁，請把它加回來，或從「版本記錄」復原。`);
  return sheet;
}

/** 右上角兩格是現在的匯率。現金那一格可以改成自己換錢的匯率。 */
function readSetting(workbook) {
  const rateAt = row => Number(sheetOf(workbook, SETTLE.TAB).value(row, SETTLE.RATE)) || 0;
  return {
    types: TYPES,
    methods: METHODS,
    home: HOME,
    there: LOCAL,
    ownRates: { 現金: rateAt(SETTLE.CASH_ROW), 刷卡: rateAt(SETTLE.CARD_ROW) },
    googleRate: 0,
    hasOwnDebts: true
  };
}

/** 「分帳」上面的綠色表格，是試算表的公式算的。 */
function readDebts(workbook) {
  const sheet = sheetOf(workbook, SETTLE.TAB);
  return rowsFrom(SETTLE.FIRST_ROW, SETTLE.LAST_ROW)
    .map(row => [SETTLE.FROM, SETTLE.TO, SETTLE.HOME, SETTLE.LOCAL].map(column => sheet.value(row, column)))
    .filter(([from, to, home]) => from && to && typeof home === 'number')
    .map(([from, to, home, local]) => ({
      from: String(from),
      to: String(to),
      amounts: { [LOCAL.name]: Number(local) || 0, [HOME.name]: home }
    }));
}

/** 「計算」分頁裡台灣銀行每天的牌告。 */
function readBankDays(workbook) {
  const sheet = sheetOf(workbook, BANK.TAB);
  return rowsFrom(BANK.FIRST_ROW, sheet.lastRow)
    .map(row => ({
      date: readDay(sheet.value(row, BANK.DATE)),
      cash: Number(sheet.value(row, BANK.CASH)) || 0,
      card: Number(sheet.value(row, BANK.CARD)) || 0
    }))
    .filter(({ date }) => date);
}

/** 大阪京都那一份，大家自己填的分頁和它自己的公式。 */
export const osakaSources = {
  plan_days: workbook => readOsakaPlan(workbook.sheet(PLAN.TAB)),
  rides: workbook => readOsakaRides(workbook.sheet(PLAN.RIDES)),
  wishes: readWishes,
  settings: workbook => [readSetting(workbook)],
  debts: readDebts,
  bank_days: readBankDays
};
