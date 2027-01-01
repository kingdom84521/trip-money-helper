export const PAYS = ['現金', '刷卡'];
export const [CASH, CARD] = PAYS;
export const NOBODY = '當場結清'; // 「誰先付」是這個的時候，每個人各付各的
export const EVERYONE = '大家認領'; // 「誰先付」是這個的時候，付了多少由每個人自己認領

/** 數字加上單位，例如「3,000 日圓」。 */
export const showMoney = (amount, { digits, unit }) =>
  `${Number(amount).toLocaleString('en-US', { maximumFractionDigits: digits })} ${unit}`;

/** 比這個小的差額是換算的零頭。 */
export const tinyOf = currency => 0.5 / 10 ** currency.digits;
