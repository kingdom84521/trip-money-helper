import { CARD } from '../terms.js';

const SPOT = ['spot_sell', '即期賣出'];
const CASH = ['cash_sell', '現金賣出'];

/** 照付款方式，從台灣銀行的牌告選一個匯率。rowFor(幣別, 日期) 給那一天的牌告，見 bank-book.js。 */
export class BankRates {
  #rowFor;

  constructor(rowFor) {
    this.#rowFor = rowFor;
  }

  /** 1 塊當地的錢換多少台幣。找不到就是 null。 */
  async find(code, day, pay) {
    const row = await this.#rowFor(code, day);
    if (!row) return null;
    const order = pay === CARD ? [SPOT, CASH] : [CASH, SPOT]; // 有些幣別只有現金或只有即期，沒有的會寫 0
    const found = order.find(([field]) => row[field] > 0);
    return found ? { rate: row[found[0]], name: `台銀${found[1]}`, source: `${row.date} 台銀${found[1]}` } : null;
  }
}
