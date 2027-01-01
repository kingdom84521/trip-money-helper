import { RequestError } from '../errors.js';

/** 檢查網站送來的內容，並轉成帳本用的格式。 */
const MAX_AMOUNT = 100_000_000;
const OLD_SITE = '網站的版本太舊了，請重新整理。';

export const cleanText = (value, max) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export function cleanAmount(value) {
  const amount = Number(value);
  if (!(amount > 0 && amount < MAX_AMOUNT)) throw new RequestError('請填大於 0 的金額。');
  return amount;
}

export function cleanDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value)) || Number.isNaN(Date.parse(value))) throw new RequestError('請選哪一天。');
  return value;
}

export function pick(value, list) {
  if (!list.includes(value)) throw new RequestError('有一個選項對不上試算表，請重新整理網頁再試一次。');
  return value;
}

export function cleanId(id) {
  if (!/^[\w-]{16,60}$/.test(String(id))) throw new RequestError(OLD_SITE);
  return String(id);
}

export const cleanMoney = ({ amount, currency }) => ({ amount: cleanAmount(amount), currency: cleanText(currency, 20) });

/** { 名字: { amount, currency } }，說好要多出錢的人。 */
export function cleanExtra(extra) {
  const entries = Object.entries(Object(extra ?? {}));
  if ((extra && typeof extra !== 'object') || extra === 0 || entries.some(([, money]) => Object(money) !== money))
    throw new RequestError(OLD_SITE);
  return Object.fromEntries(entries.map(([name, money]) => [cleanText(name, 40), cleanMoney(money)]));
}

export const cleanExpense = data => ({
  date: cleanDate(data.date),
  item: cleanText(data.item, 40),
  type: cleanText(data.type, 20),
  ...cleanMoney(data),
  pay: cleanText(data.pay, 20),
  payer: cleanText(data.payer, 40),
  extra: cleanExtra(data.extra),
  flag: data.flag === true,
  stop: cleanText(data.stop, 80)
});

export const cleanRepayment = data => ({
  date: cleanDate(data.date),
  from: cleanText(data.from, 40),
  to: cleanText(data.to, 40),
  ...cleanMoney(data),
  method: cleanText(data.method, 20)
});

export const cleanItems = items =>
  (items || []).map(({ date, item, amount, currency }) => ({
    date: cleanDate(date),
    item: cleanText(item, 40),
    amount: Number(amount),
    currency: cleanText(currency, 20)
  }));
