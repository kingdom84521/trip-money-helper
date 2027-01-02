import { defineEntity, p } from '@mikro-orm/core';

/**
 * 一起記帳的資料。每一種一個 Model，存在試算表裡看不到的分頁（資料表），一筆一列，用「代號」認。
 * tableName 是分頁的名稱，fieldName 是欄位的名稱；日期的欄位寫 columnType('date')。
 */
export class Member {}
export class Expense {}
export class Share {}
export class Payment {}
export class Repayment {}
export class Settlement {}

const id = () => p.integer().primary().autoincrement().fieldName('代號');
const text = name => p.string().fieldName(name).default('');
const number = name => p.double().fieldName(name);
const day = name => p.string().fieldName(name).columnType('date');
/** 在看得到的分頁是第幾列。別的地方直接寫進資料表的還沒有，齊全的話會改成 TO_SHOW，存的時候就排進去。 */
const place = () => p.integer().fieldName('列').nullable();
export const TO_SHOW = 0;

export const MemberSchema = defineEntity({
  class: Member,
  tableName: '資料_成員',
  properties: {
    id: id(),
    name: text('名字'),
    tag: text('識別碼'), // 名字會改，這個不會。手機用它認人
    formerNames: text('用過的名字'), // 用「、」隔開
    place: place()
  }
});

/** settling 是錢怎麼付的：有人先付就是空的，不然是「當場結清」或「大家認領」。 */
export const ExpenseSchema = defineEntity({
  class: Expense,
  tableName: '資料_消費',
  properties: {
    id: id(),
    place: place(),
    date: day('日期'),
    item: text('項目'),
    type: text('類別'),
    amount: number('金額'),
    currency: text('幣別'),
    pay: text('付款方式'),
    rate: number('匯率').nullable(), // 還查不到就是空的，之後會補
    rateSource: text('匯率來源'),
    payer: () => p.manyToOne(Member).fieldName('誰先付').nullable(),
    settling: text('怎麼結'),
    flag: p.boolean().fieldName('有人要多出').default(false),
    askedBy: () => p.manyToOne(Member).fieldName('誰說有人要多出').nullable(),
    stop: text('哪一站'),
    shares: () => p.oneToMany(Share).mappedBy('expense').orphanRemoval(),
    payments: () => p.oneToMany(Payment).mappedBy('expense').orphanRemoval()
  }
});

/** 一筆消費裡，一個人要分攤。說好多出錢的話，寫多出多少和哪一種錢。 */
export const ShareSchema = defineEntity({
  class: Share,
  tableName: '資料_分攤',
  properties: {
    id: id(),
    expense: () => p.manyToOne(Expense).fieldName('消費'),
    member: () => p.manyToOne(Member).fieldName('成員'),
    extra: number('多出').nullable(),
    extraCurrency: text('多出的幣別')
  }
});

/** 「大家認領」的消費，一個人付了多少。 */
export const PaymentSchema = defineEntity({
  class: Payment,
  tableName: '資料_付款',
  properties: {
    id: id(),
    place: place(),
    expense: () => p.manyToOne(Expense).fieldName('消費'),
    member: () => p.manyToOne(Member).fieldName('誰付'),
    date: day('日期'),
    amount: number('金額'),
    currency: text('幣別'),
    pay: text('付款方式')
  }
});

export const RepaymentSchema = defineEntity({
  class: Repayment,
  tableName: '資料_還錢',
  properties: {
    id: id(),
    place: place(),
    date: day('日期'),
    from: () => p.manyToOne(Member).fieldName('誰給'),
    to: () => p.manyToOne(Member).fieldName('給誰'),
    amount: number('金額'),
    currency: text('幣別'),
    rate: number('匯率').nullable(),
    rateSource: text('匯率來源'),
    method: text('怎麼給'),
    settlements: () => p.oneToMany(Settlement).mappedBy('repayment').orphanRemoval()
  }
});

/** 一次還錢結掉的其中一筆。記的是當時的日期和項目，那筆消費之後拿回來改也對得到。 */
export const SettlementSchema = defineEntity({
  class: Settlement,
  tableName: '資料_結清',
  properties: {
    id: id(),
    repayment: () => p.manyToOne(Repayment).fieldName('還錢'),
    date: day('日期'),
    item: text('項目'),
    amount: number('金額'),
    currency: text('幣別')
  }
});

export const RECORDS = [MemberSchema, ExpenseSchema, ShareSchema, PaymentSchema, RepaymentSchema, SettlementSchema];
