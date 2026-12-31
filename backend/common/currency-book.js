export const CASH = '現金';
export const CARD = '刷卡';
export const PAY_METHODS = [CASH, CARD];

/** 一起的團只給幣別的名稱，沒有給代碼。名稱跟 templates/new-trip.json 的一樣。 */
const CODES = {
  日圓: 'JPY',
  韓元: 'KRW',
  美金: 'USD',
  歐元: 'EUR',
  英鎊: 'GBP',
  泰銖: 'THB',
  馬來幣: 'MYR',
  新加坡幣: 'SGD',
  越南盾: 'VND',
  港幣: 'HKD',
  人民幣: 'CNY',
  澳幣: 'AUD',
  台幣: 'TWD'
};

/** 一團用到的幣別和匯率。第一個幣別是當地的錢，最後一個是本國的錢；匯率是 1 塊當地的錢換多少本國的錢。 */
export class CurrencyBook {
  constructor({ currencies, rates = {}, rateNames = {} }) {
    this.currencies = currencies;
    this.rates = rates;
    this.rateNames = rateNames;
  }

  get local() {
    return this.currencies[0].name;
  }

  get home() {
    return this.currencies[this.currencies.length - 1].name;
  }

  get names() {
    return this.currencies.map(c => c.name);
  }

  get isSingle() {
    return this.currencies.length === 1;
  }

  get cashRate() {
    return this.rates[CASH] || 0;
  }

  codeOf(name) {
    return this.#find(name)?.code || CODES[name] || name;
  }

  digitsOf(name) {
    return this.#find(name)?.digits || 0;
  }

  unitOf(name) {
    return this.#find(name)?.unit || name;
  }

  /** 試算表用的數字格式。 */
  patternOf(name) {
    const digits = this.digitsOf(name);
    return digits ? `#,##0.${'0'.repeat(digits)}` : '#,##0';
  }

  /** 比這個還小就當作沒有差。 */
  tolerance(name) {
    return 0.5 / 10 ** this.digitsOf(name);
  }

  format(amount, name) {
    return Number(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: this.digitsOf(name) });
  }

  withUnit(amount, name) {
    return `${this.format(amount, name)} ${this.unitOf(name)}`;
  }

  /** 各種幣別分開寫，沒有花的不寫，例如「1,700 日圓、351 元」。 */
  listTotals(totals) {
    const spent = Object.entries(totals).filter(([, amount]) => amount);
    return spent.map(([name, amount]) => this.withUnit(amount, name)).join('、') || this.withUnit(0, this.local);
  }

  /** 用刷卡還是現金的匯率：只有付當地的錢才看怎麼付。 */
  payForRate({ currency, pay }) {
    return currency === this.local ? pay : CASH;
  }

  rateFor(record) {
    if (this.isSingle) return 1;
    return record.rate || this.rates[record.pay] || 0;
  }

  /** 換成當地的錢，沒有匯率就是 0。 */
  toLocal(amount, currency, rate) {
    if (currency === this.local) return amount;
    const used = rate || this.cashRate;
    return used ? amount / used : 0;
  }

  /** 換成指定的幣別，沒有匯率就是 0。 */
  convert(amount, target, pay = CASH) {
    const rate = this.rates[pay];
    if (!rate) return 0;
    return target === this.local ? amount / rate : amount * rate;
  }

  /** 用某一筆自己的匯率，換成指定的幣別。 */
  convertAt(amount, from, target, rate) {
    if (from === target) return amount;
    return target === this.local ? amount / rate : amount * rate;
  }

  /** 換算後可以放回輸入框的文字；沒有匯率就保留原本的數字。 */
  convertToText(amount, target, pay = CASH) {
    return this.format(this.convert(amount, target, pay) || amount, target);
  }

  /** 每一種幣別各加多少，不換算。 */
  totalsOf(items) {
    const totals = Object.fromEntries(this.names.map(name => [name, 0]));
    items.forEach(({ amount, currency }) => {
      totals[currency] = (totals[currency] || 0) + amount;
    });
    return totals;
  }

  #find(name) {
    return this.currencies.find(c => c.name === name);
  }
}
