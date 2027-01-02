import { CARD, CASH, PAYS } from '../terms.js';

const NO_NEED = { rate: 1, name: '不用換算', source: '不用換算' };
const OWN = '自己填的匯率';
const GOOGLE = 'Google 財經';

/** 1 塊當地的錢換多少自己國家的錢，照「分帳設定」選的來源找。 */
export class TripRates {
  #setting;
  #bank;

  constructor({ setting, bank }) {
    this.#setting = setting;
    this.#bank = bank;
  }

  /** 找到的是 { rate, name, source }，找不到是 null。 */
  async find({ date, pay }) {
    const { home, there, rateFrom, ownRates, googleRate } = this.#setting;
    if (!there) return NO_NEED;
    if (rateFrom === '自己填') return ownRates[pay] > 0 ? { rate: ownRates[pay], name: OWN, source: OWN } : null;
    const bank =
      rateFrom === '台灣銀行' && home.code === 'TWD' && (await this.#bank.find(there.code, date, pay === CARD ? CARD : CASH));
    if (bank) return bank;
    return googleRate > 0 ? { rate: googleRate, name: GOOGLE, source: GOOGLE } : null;
  }

  /** 每一種付款方式在這一天的匯率，和匯率是哪裡來的。 */
  async all(date) {
    if (!this.#setting.there) return { rates: {}, rateNames: {} };
    const found = await Promise.all(PAYS.map(pay => this.find({ date, pay })));
    return {
      rates: Object.fromEntries(PAYS.map((pay, i) => [pay, found[i]?.rate ?? 0])),
      rateNames: Object.fromEntries(PAYS.map((pay, i) => [pay, found[i]?.name ?? '']))
    };
  }

  async forRepayment({ date, settles, rate }) {
    const { home, there } = this.#setting;
    if (settles && there && settles.amounts[there.name] > 0)
      return { rate: settles.amounts[home.name] / settles.amounts[there.name], source: '還清時用欠款的平均匯率' };
    if (rate) return { rate, source: '結清的那幾筆消費的匯率' };
    return this.find({ date, pay: CASH });
  }
}
