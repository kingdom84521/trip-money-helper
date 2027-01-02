import { defineEntity, p } from '@mikro-orm/core';

/**
 * 大家自己在試算表填的東西：行程、時刻表、想去的地方、設定。每一份試算表的排法不一樣，
 * 由 database/sources 整理成這裡的樣子。只讀，不會寫回去。
 */
export class PlanDay {}
export class Ride {}
export class Wish {}
export class Setting {}
/** 「大阪京都」那一份自己有公式算誰欠誰、查每天的匯率，等於資料庫的 view。 */
export class Debt {}
export class BankDay {}

const id = () => p.integer().primary();
const text = () => p.string().default('');

/** 一天的行程。steps 是照順序經過的每一個點。 */
export const PlanDaySchema = defineEntity({
  class: PlanDay,
  tableName: 'plan_days',
  readonly: true,
  properties: { id: id(), date: text(), steps: p.json() }
});

export const RideSchema = defineEntity({
  class: Ride,
  tableName: 'rides',
  readonly: true,
  properties: { id: id(), date: text(), from: text(), to: text(), line: text(), type: text(), min: p.double(), times: text() }
});

export const WishSchema = defineEntity({
  class: Wish,
  tableName: 'wishes',
  readonly: true,
  properties: { id: id(), name: text(), city: text(), map: text() }
});

/** 一團只有一筆。there 是當地的錢，在國內旅行就是 null。 */
export const SettingSchema = defineEntity({
  class: Setting,
  tableName: 'settings',
  readonly: true,
  properties: {
    id: id(),
    types: p.json(),
    methods: p.json(),
    home: p.json(),
    there: p.json().nullable(),
    rateFrom: text(),
    ownRates: p.json(),
    googleRate: p.double(),
    hasOwnDebts: p.boolean().default(false) // 試算表自己有公式算誰欠誰
  }
});

export const DebtSchema = defineEntity({
  class: Debt,
  tableName: 'debts',
  readonly: true,
  properties: { id: id(), from: text(), to: text(), amounts: p.json() }
});

export const BankDaySchema = defineEntity({
  class: BankDay,
  tableName: 'bank_days',
  readonly: true,
  properties: { id: id(), date: text(), cash: p.double(), card: p.double() }
});

export const SOURCES = [PlanDaySchema, RideSchema, WishSchema, SettingSchema, DebtSchema, BankDaySchema];
