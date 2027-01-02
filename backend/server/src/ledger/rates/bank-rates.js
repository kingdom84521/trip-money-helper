import { CARD } from '../terms.js';

const SOURCE = 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate';
const KEEP_MS = 3_600_000;
const TIMEOUT_MS = 10_000;
const DAYS_BACK = 14; // 連假沒有牌告，往前找到上一個營業日
const MS_PER_DAY = 86_400_000;
const SPOT = ['spot_sell', '即期賣出'];
const CASH = ['cash_sell', '現金賣出'];

const daysBefore = (day, count) => new Date(Date.parse(day) - count * MS_PER_DAY).toISOString().slice(0, 10);

/** 台灣銀行牌告匯率，資料來自 FinMind。 */
export class BankRates {
  #fetch;
  #now;
  #known = new Map();

  constructor({ fetch, now = Date.now }) {
    this.#fetch = fetch;
    this.#now = now;
  }

  /** 1 塊當地的錢換多少台幣。找不到就是 null。 */
  async find(code, day, pay) {
    const row = await this.#latest(code, day);
    if (!row) return null;
    const order = pay === CARD ? [SPOT, CASH] : [CASH, SPOT]; // 有些幣別只有現金或只有即期，沒有的會寫 0
    const found = order.find(([field]) => row[field] > 0);
    return found ? { rate: row[found[0]], name: `台銀${found[1]}`, source: `${row.date} 台銀${found[1]}` } : null;
  }

  async #latest(code, day) {
    const key = `${code} ${day}`;
    const known = this.#known.get(key);
    if (known && known.until > this.#now()) return known.row;
    try {
      const url = `${SOURCE}&data_id=${code}&start_date=${daysBefore(day, DAYS_BACK)}&end_date=${day}`;
      const response = await this.#fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const row = (await response.json()).data.at(-1) ?? null;
      this.#known.set(key, { row, until: this.#now() + KEEP_MS });
      return row;
    } catch (error) {
      console.error('bank', error.message);
      return null;
    }
  }
}
