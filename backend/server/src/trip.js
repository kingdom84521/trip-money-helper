import { RequestError } from './errors.js';

const TAB = '名單';
const SPARE_MS = 60_000; // 快過期的就先換新的

/** 一團的資料在開團的人的試算表裡，這裡只記試算表是哪一份，和加密過的授權。 */
export class Trip {
  #storage;
  #google;
  #vault;
  #token = null;
  #queue = Promise.resolve();

  constructor({ storage, google, vault }) {
    this.#storage = storage;
    this.#google = google;
    this.#vault = vault;
  }

  create({ code, title, key }) {
    return this.#inOrder(async () => {
      const { refreshToken, ...token } = await this.#google.exchange(code);
      if (!refreshToken) throw new RequestError('Google 沒有給可以一直用的授權。', 401);
      this.#keep(token);
      const sheet = await this.#google.createSheet(this.#token.value, title, TAB);
      await this.#storage.put('trip', { sheet, key, grant: await this.#vault.lock(refreshToken) });
      return { sheet };
    });
  }

  members(key) {
    return this.#inOrder(async () => {
      const { sheet } = await this.#open(key);
      return this.#google.readColumn(await this.#accessToken(), sheet, TAB);
    });
  }

  join(key, name) {
    return this.#inOrder(async () => {
      const { sheet } = await this.#open(key);
      const token = await this.#accessToken();
      const names = await this.#google.readColumn(token, sheet, TAB);
      if (names.includes(name)) throw new RequestError(`已經有人叫「${name}」了，請換一個名字。`);
      await this.#google.append(token, sheet, TAB, [name]);
      return [...names, name];
    });
  }

  /** 同一團一次只做一件事，兩個人同時記才不會互相蓋掉。 */
  #inOrder(work) {
    const result = this.#queue.then(work);
    this.#queue = result.catch(() => {});
    return result;
  }

  async #open(key) {
    const trip = await this.#storage.get('trip');
    if (!trip || trip.key !== key) throw new RequestError('網址不對，請跟開團的人再要一次。', 404);
    return trip;
  }

  async #accessToken() {
    if (!this.#token || this.#token.until < Date.now() + SPARE_MS) {
      const { grant } = await this.#storage.get('trip');
      this.#keep(await this.#google.refresh(await this.#vault.unlock(grant)));
    }
    return this.#token.value;
  }

  #keep({ accessToken, seconds }) {
    this.#token = { value: accessToken, until: Date.now() + seconds * 1000 };
  }
}
