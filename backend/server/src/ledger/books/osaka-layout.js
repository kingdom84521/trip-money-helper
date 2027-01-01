/** 大阪京都那一份試算表的分頁和欄位位置，從 1 開始。它比網站早做好，誰欠誰由試算表的公式計算。 */
export const MEMBER_COUNT = 5;

export const EXPENSE = Object.freeze({
  TAB: '消費紀錄',
  FIRST_ROW: 4,
  DATE: 1,
  ITEM: 2,
  TYPE: 3,
  AMOUNT: 4,
  CURRENCY: 5,
  PAY: 6,
  RATE: 7,
  PAYER: 10,
  MEMBER: 11,
  EXTRA: 16, // 每個人兩格：多出多少、哪一種錢
  FLAG: 26,
  REMARK: 30,
  PROOF: 31,
  STOP: 32
});

export const PAID = Object.freeze({
  TAB: '付款紀錄',
  FIRST_ROW: 2,
  DATE: 1,
  ORDER: 2,
  NAME: 3,
  AMOUNT: 4,
  CURRENCY: 5,
  PAY: 6
});

export const SETTLE = Object.freeze({
  TAB: '分帳',
  FIRST_ROW: 3,
  LAST_ROW: 7,
  NAME: 1,
  FROM: 8,
  TO: 9,
  HOME: 10,
  LOCAL: 11,
  RATE: 17,
  CASH_ROW: 1,
  CARD_ROW: 2
});

export const REPAY = Object.freeze({
  TAB: '分帳',
  FIRST_ROW: 11,
  DATE: 1,
  FROM: 2,
  TO: 3,
  AMOUNT: 4,
  CURRENCY: 5,
  RATE: 6,
  METHOD: 12,
  ITEMS: 13
});

export const BANK = Object.freeze({ TAB: '計算', AREA: 'AG3:AL342', DATE: 33, CASH: 36, CARD: 38, FIRST_ROW: 3 });

export const PLAN = Object.freeze({ TAB: '行程', RIDES: '時刻表', YEAR: 2027 });

export const LOCAL = Object.freeze({ name: '日圓', unit: '日圓', digits: 0 });
export const HOME = Object.freeze({ name: '台幣', unit: '元', digits: 0 });
export const TYPES = ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'];
export const METHODS = ['現金', '銀行轉帳', 'LINE Pay', '街口支付'];
