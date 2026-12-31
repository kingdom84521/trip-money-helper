import { FakeGoogle } from './fake-google.js';
import { fakeAppsScript } from './fake-apps-script.js';

export const CONTRIBUTOR = 'danny@example.com';
const SCRIPT = /^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec$/;
const PAGE_SIZE = 100;

/** 網站會連到的所有外部服務，都換成假的：每一趟一起的旅行、Google、匯率、GitHub。 */
export class FakeServices {
  constructor({ rate = 0.21, spotRate = 0.215 } = {}) {
    this.google = new FakeGoogle({ email: CONTRIBUTOR });
    this.quote = { date: '2027-02-19', cash_sell: rate, spot_sell: spotRate };
    this.ledgers = new Map();
    this.calls = []; // 送到一起的團的每一次呼叫
    this.unknown = [];
    this.isOffline = false;
    this.isLegacyLedger = false; // 試算表貼的是還沒有名單的舊程式
    this.commits = [{ commit: { author: { email: CONTRIBUTOR }, message: 'x' } }];
  }

  /** 開一趟一起的旅行，回傳加入用的 { id, key }。 */
  openLedger(id, names) {
    const ledger = fakeAppsScript([this.quote], { names });
    this.ledgers.set(id, ledger);
    return { id, key: ledger.key, ledger };
  }

  handles(url) {
    return /^https:\/\/(script\.google\.com|www\.googleapis\.com|sheets\.googleapis\.com|api\.finmindtrade\.com|api\.github\.com)\//.test(
      url
    );
  }

  handle(url, method = 'GET', body = null) {
    if (this.isOffline) throw new TypeError('Failed to fetch');
    const script = SCRIPT.exec(url);
    if (script) return this.#callLedger(script[1], body);
    if (this.google.handles(url)) return this.google.handle(url, method, body);
    if (url.startsWith('https://api.finmindtrade.com/')) return { status: 200, json: { data: [this.quote] } };
    if (url.startsWith('https://api.github.com/')) return { status: 200, json: this.commits.slice(0, PAGE_SIZE) };
    this.unknown.push(url);
    return { status: 404, json: {} };
  }

  fetch = async (url, { method, body, signal } = {}) => {
    signal?.throwIfAborted();
    const { status, json } = this.handle(String(url), method, typeof body === 'string' ? body : null);
    return new Response(JSON.stringify(json), { status });
  };

  #callLedger(id, body) {
    const ledger = this.ledgers.get(id);
    if (!ledger) return { status: 200, json: { error: '網址不對。' } };
    this.calls.push(JSON.parse(body));
    const answer = JSON.parse(JSON.stringify(ledger.context.doPost({ postData: { contents: body } })));
    if (this.isLegacyLedger) [answer.value, answer.value?.state].filter(Boolean).forEach(state => delete state.people);
    return { status: 200, json: answer };
  }
}
