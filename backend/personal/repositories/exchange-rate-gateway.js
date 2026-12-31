import { CARD, CASH } from '../../common/currency-book.js';

const SOURCE = 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate';
const LOOKBACK_DAYS = 14;
const MS_PER_DAY = 86_400_000;

/** 台灣銀行牌告匯率，資料來自 FinMind。跟一起的團用同樣的規則：現金用現金賣出，刷卡用即期賣出，沒有就用另一種。 */
export class ExchangeRateGateway {
  #fetch;
  #now;

  constructor(fetch, now = Date.now) {
    this.#fetch = fetch;
    this.#now = now;
  }

  async latest(code) {
    const from = new Date(this.#now() - LOOKBACK_DAYS * MS_PER_DAY).toISOString().slice(0, 10);
    const response = await this.#fetch(`${SOURCE}&data_id=${code}&start_date=${from}`);
    const quote = (await response.json()).data.pop();
    const cash = { rate: quote.cash_sell, name: '台銀現金賣出' };
    const spot = { rate: quote.spot_sell, name: '台銀即期賣出' };
    const forCash = cash.rate > 0 ? cash : spot;
    const forCard = spot.rate > 0 ? spot : cash;
    return { rates: { [CASH]: forCash.rate, [CARD]: forCard.rate }, rateNames: { [CASH]: forCash.name, [CARD]: forCard.name } };
  }
}
