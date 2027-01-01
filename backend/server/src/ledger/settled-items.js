import { slashed } from '../sheets/day.js';

/** 還錢結掉的那幾筆消費，在試算表裡寫成一行一筆，例如「2027/2/21 晚餐 1,000 日圓」。 */
const LINE = /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (.+) ([\d,]+(?:\.\d+)?) (\S+)$/;

export const writeItems = items =>
  (items || [])
    .map(({ date, item, amount, currency }) => {
      const money = Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 });
      return `${slashed(date)} ${item} ${money} ${currency}`;
    })
    .join('\n');

export const readItems = text =>
  String(text)
    .split('\n')
    .map(line => LINE.exec(line.trim()))
    .filter(Boolean)
    .map(([, year, month, day, item, amount, currency]) => ({
      date: [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-'),
      item,
      amount: Number(amount.replaceAll(',', '')),
      currency
    }));
