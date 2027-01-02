const SOURCE = 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate';
const ASK_AGAIN_MS = 3_600_000; // 那一天還沒有牌告，一小時後再看
const BLOCKED_MS = 600_000; // 問不到就先停，一直問會被擋更久
const TIMEOUT_MS = 8_000;
const DAYS_BACK = 14; // 連假沒有牌告，往前找到上一個營業日
const MS_PER_DAY = 86_400_000;
const KEPT_ROWS = 400;

const daysBefore = (day, count) => new Date(Date.parse(day) - count * MS_PER_DAY).toISOString().slice(0, 10);
const byDate = (a, b) => a.date.localeCompare(b.date);

function merge(known, found) {
  const rows = new Map([...known, ...found].map(row => [row.date, row]));
  return [...rows.values()].sort(byDate).slice(-KEPT_ROWS);
}

/**
 * 台灣銀行每天的牌告匯率，資料來自 FinMind。全部的團共用一份，查過的存下來。
 * FinMind 有次數上限，又跟別人共用同一個網路位址，所以能少問就少問，問不到就用最近一個營業日的。
 */
export class BankBook {
  #fetch;
  #storage;
  #now;
  #asking = new Map();
  #blockedUntil = -Infinity;

  constructor({ fetch, storage, now = Date.now }) {
    this.#fetch = fetch;
    this.#storage = storage;
    this.#now = now;
  }

  /** 那一天或之前最近一個營業日的牌告，兩個星期內都沒有就是 null。 */
  async rowFor(code, day) {
    const key = `bank ${code}`;
    const known = await this.#open(key);
    if (this.#needsAsking(known, day)) await this.#askOnce(key, code, day);
    const { rows } = await this.#open(key);
    return rows.findLast(({ date }) => date <= day && date >= daysBefore(day, DAYS_BACK)) ?? null;
  }

  async #open(key) {
    return (await this.#storage.get(key)) ?? { rows: [], until: {} };
  }

  #needsAsking({ rows, until }, day) {
    return !rows.some(({ date }) => date === day) && !(until[day] > this.#now()) && this.#now() >= this.#blockedUntil;
  }

  /** 好幾團同時問一樣的，一起等同一個回答。 */
  #askOnce(key, code, day) {
    const id = `${key} ${day}`;
    if (!this.#asking.has(id))
      this.#asking.set(
        id,
        this.#ask(key, code, day).finally(() => this.#asking.delete(id))
      );
    return this.#asking.get(id);
  }

  async #ask(key, code, day) {
    try {
      const url = `${SOURCE}&data_id=${encodeURIComponent(code)}&start_date=${daysBefore(day, DAYS_BACK)}&end_date=${day}`;
      const response = await this.#fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const { data, msg } = await response.json();
      if (!Array.isArray(data)) throw new Error(`${response.status} ${msg}`);
      const now = this.#now();
      const { rows, until } = await this.#open(key); // 等的時候可能有別的存進來
      const waiting = Object.entries({ ...until, [day]: now + ASK_AGAIN_MS }).filter(([, time]) => time > now);
      await this.#storage.put(key, { rows: merge(rows, data), until: Object.fromEntries(waiting) });
    } catch (error) {
      console.error('bank', error.message);
      this.#blockedUntil = this.#now() + BLOCKED_MS;
    }
  }
}
