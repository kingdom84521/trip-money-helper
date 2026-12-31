import { sumBy } from '../../common/numbers.js';
import { spentOn } from './expense-ledger.js';

export const PROXY_CATEGORY = '代購';
export const NO_CATEGORY = '沒有分類';

/** 圖表要比大小，所以都用每一筆自己的匯率換成當地的錢。沒有匯率的那一筆算不進來。 */
function inLocal(entry, amount, money) {
  if (entry.currency === money.local) return amount;
  return entry.rate ? amount / entry.rate : 0;
}

function split(entry, money) {
  const total = inLocal(entry, spentOn(entry), money);
  const proxy = Math.min(total, inLocal(entry, entry.proxy, money));
  return { date: entry.date, type: entry.type || NO_CATEGORY, own: total - proxy, proxy };
}

function addTo(totals, key, amount) {
  totals.set(key, (totals.get(key) || 0) + amount);
}

/** 四捨五入之後加起來還是 100%：零頭最大的先進位。 */
export function toPercents(amounts) {
  const total = sumBy(amounts, amount => amount);
  if (!total) return amounts.map(() => 0);
  const exact = amounts.map(amount => (amount * 100) / total);
  const percents = exact.map(Math.floor);
  const missing = 100 - sumBy(percents, percent => percent);
  exact
    .map((value, index) => ({ index, fraction: value - percents[index] }))
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, missing)
    .forEach(({ index }) => percents[index]++);
  return percents;
}

/**
 * 花在哪些類別、每天花多少。代購自己是一類，排在最後；其他照金額由大到小。
 * @returns {{ categories: { name: string, amount: number, percent: number }[], days: { date: string, own: number, proxy: number }[], proxy: number, total: number }}
 */
export function analyzeSpending(entries, money) {
  const parts = entries.map(entry => split(entry, money));
  const byType = new Map();
  const byDay = new Map();
  parts.forEach(({ date, type, own, proxy }) => {
    addTo(byType, type, own);
    const day = byDay.get(date) || { date, own: 0, proxy: 0 };
    byDay.set(date, { date, own: day.own + own, proxy: day.proxy + proxy });
  });
  const proxy = sumBy(parts, part => part.proxy);
  const ranked = [...byType].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  const categories = [...ranked, { name: PROXY_CATEGORY, amount: proxy }].filter(category => category.amount > 0);
  const percents = toPercents(categories.map(category => category.amount));
  return {
    categories: categories.map((category, index) => ({ ...category, percent: percents[index] })),
    days: [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    proxy,
    total: sumBy(categories, category => category.amount)
  };
}
