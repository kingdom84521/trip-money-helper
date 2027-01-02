import { CARD, CASH } from '../terms.js';

const TINY_RATE = 1e-6;

/** 大阪京都那一份的匯率：試算表右上角那兩格，和台灣銀行每天的牌告。 */
export class OsakaRates {
  #setting;
  #days;
  #today;

  /** days 是 [{ date, cash, card }]，照日期排。 */
  constructor({ setting, bankDays, today }) {
    this.#setting = setting;
    this.#days = bankDays;
    this.#today = today;
  }

  /** 刷日圓用即期賣出；付現金，或是把台幣換算成日圓，都用現金賣出。假日用前一個營業日。 */
  async find({ date, currency, pay }) {
    const isCard = currency === this.#setting.there.name && pay === CARD;
    const rate = isCard ? this.#bankRate(date, 'card') : this.#ownCashRate() || this.#bankRate(date, 'cash');
    return rate ? { rate, source: '' } : null;
  }

  async all() {
    return { rates: this.#setting.ownRates, rateNames: { 現金: '台銀現金賣出', 刷卡: '台銀即期賣出' } };
  }

  async forRepayment({ date, settles, rate }) {
    const { home, there } = this.#setting;
    const settled = settles?.amounts[there.name] > 0 && settles.amounts[home.name] / settles.amounts[there.name];
    const known = settled || rate;
    return known ? { rate: known, source: '' } : this.find({ date, currency: home.name, pay: CASH });
  }

  /** 上面那格現金匯率可以改成自己換錢的匯率。跟台灣銀行最新的牌告不一樣，就是改過了。 */
  #ownCashRate() {
    const now = this.#setting.ownRates[CASH];
    return now > 0 && Math.abs(now - this.#bankRate(this.#today, 'cash')) > TINY_RATE ? now : 0;
  }

  #bankRate(date, kind) {
    return this.#days.filter(day => day.date <= date && day[kind] > 0).at(-1)?.[kind] ?? 0;
  }
}
