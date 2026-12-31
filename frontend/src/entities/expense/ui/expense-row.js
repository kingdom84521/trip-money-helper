import { shortDate, spentOn } from '../../../shared/api/index.js';
import { row, tag } from '../../../shared/ui/index.js';

const isPaidByOther = entry => entry.payer && entry.payer !== '我';

function describe(entry, money) {
  if (!entry.split) return [entry.type, entry.pay, entry.stop].filter(Boolean).join('，');
  return `總共 ${money.withUnit(entry.amount, entry.currency)}${isPaidByOther(entry) ? `，${entry.payer}先付` : ''}`;
}

function tagsOf(entry) {
  if (entry.open) return [tag('還沒分攤', { isHot: true })];
  return [entry.proxy > 0 && tag('代購'), entry.split && tag('分帳'), entry.record?.refund && tag('退稅')].filter(Boolean);
}

/** 我的花費裡的一筆。 */
export function expenseRow(entry, { money, onclick }) {
  const amount = entry.share === null ? entry.amount : entry.share;
  return row(entry.item || '還沒填名稱', {
    sub: describe(entry, money),
    tags: tagsOf(entry),
    right: money.withUnit(amount, entry.currency),
    onclick
  });
}

const ALREADY_SHOWN = '名稱待填'; // 名稱那裡已經寫了「還沒填名稱」

/** 還要補資料的那幾筆。 */
export function unfinishedRow(entry, { money, onclick }) {
  const missing = entry.missing.filter(text => text !== ALREADY_SHOWN);
  return row(entry.item || '還沒填名稱', {
    sub: shortDate(entry.date),
    tags: missing.map(text => tag(text, { isHot: true })),
    right: money.withUnit(entry.amount, entry.currency),
    onclick,
    look: 'ask'
  });
}

/** 在某一站花的，只看自己的部分。 */
export const entryAtStopRow = (entry, { money, onclick }) =>
  row(entry.item || '還沒填名稱', {
    sub: entry.split ? `總共 ${money.withUnit(entry.amount, entry.currency)}` : entry.pay,
    tags: tagsOf(entry),
    right: money.withUnit(spentOn(entry), entry.currency),
    onclick
  });
