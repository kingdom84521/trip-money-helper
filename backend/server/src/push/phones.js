import { RequestError } from '../errors.js';
import { fromBase64 } from '../bytes.js';

const HOSTS =
  /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|[\w-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\//;
const MAX_ENDPOINT = 1000;
const GONE = [404, 410]; // 那支手機已經關掉通知

/** 這一團裡允許過通知的手機。記的是人的代號，所以改了名字還是收得到。 */
export class Phones {
  #push;
  #keys;
  #list;

  /** list 是上次存下來的 [{ tag, endpoint, p256dh, auth }]。 */
  constructor({ push, keys, list = [] }) {
    this.#push = push;
    this.#keys = keys;
    this.#list = list;
  }

  get saved() {
    return this.#list;
  }

  add(tag, subscription) {
    if (!tag) throw new RequestError('找不到這個名字，請重新整理網頁。');
    const { endpoint = '', keys: { p256dh, auth } = {} } = Object(subscription);
    if (endpoint.length > MAX_ENDPOINT || !HOSTS.test(endpoint)) throw new RequestError('這個瀏覽器的通知還沒有支援。');
    if (fromBase64(p256dh).length !== 65 || fromBase64(auth).length !== 16)
      throw new RequestError('通知的資料不完整，請再按一次。');
    this.remove(endpoint);
    this.#list.push({ tag, endpoint, p256dh, auth });
  }

  remove(endpoint) {
    this.#list = this.#list.filter(phone => phone.endpoint !== endpoint);
  }

  /** 送到這個人允許過的每一支手機。status 是 sent、none（還沒允許通知）或 failed，codes 是失敗的代碼。 */
  async notify(tag, message) {
    const phones = this.#list.filter(phone => phone.tag === tag);
    if (!phones.length) return { status: 'none', codes: [] };
    const codes = await Promise.all(phones.map(phone => this.#push.send(phone, message, this.#keys)));
    phones.filter((phone, i) => GONE.includes(codes[i])).forEach(({ endpoint }) => this.remove(endpoint));
    const isSent = code => code >= 200 && code < 300;
    return { status: codes.some(isSent) ? 'sent' : 'failed', codes: codes.filter(code => !isSent(code)) };
  }
}
