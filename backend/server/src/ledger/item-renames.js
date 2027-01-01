import { EVERYONE } from './terms.js';

const isSameRow = (a, b) => a.row === b.row && a.date === b.date && a.amount === b.amount;

/** 之後用來比對的樣子。 */
export const fingerprints = expenses =>
  expenses.map(({ row, date, amount, item, payer }) => ({ row, date, amount, item, payer }));

/**
 * 跟上次看到的比，找出有人在試算表改了項目名稱的消費。
 * 只看位置、日期、金額都一樣的；原本的名稱還在別的地方，就是搬動了位置，不是改名稱。
 */
export function findRenamedItems(before, after) {
  const isStillThere = old => after.some(({ date, item }) => item === old.item && date === old.date);
  return before.flatMap(old => {
    const now = after.find(each => isSameRow(each, old));
    if (!now || now.item === old.item || !now.item || isStillThere(old)) return [];
    const { date, amount } = old;
    return [{ date, amount, old: old.item, now: now.item, isOrder: now.payer === EVERYONE }];
  });
}
