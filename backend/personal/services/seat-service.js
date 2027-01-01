const LEASE_MS = 120_000; // 要跟 backend/server/src/seats.js 一樣
const KEY = 'seat';

/** 試算表的額度是所有人一起用的，所以同時使用的人數有上限。 */
export class SeatService {
  #gateway;
  #database;
  #clock;
  #createId;
  #grantedAt = -Infinity;
  #isCrowded = false;

  constructor({ gateway, database, now, createId }) {
    this.#gateway = gateway;
    this.#database = database;
    this.#clock = now;
    this.#createId = createId;
  }

  /** 一半以上的位子有人了。 */
  get isCrowded() {
    return this.#isCrowded;
  }

  /** 回傳可不可以用。一打開和使用中每分鐘都要問。問不到就放行，才不會後端一壞所有人都不能用。 */
  async take() {
    if (!this.#gateway.isUsed) return true;
    const now = this.#clock();
    try {
      const { isAllowed, isCrowded } = await this.#gateway.take(this.#id(), now - this.#grantedAt < LEASE_MS);
      this.#isCrowded = isCrowded;
      if (isAllowed) this.#grantedAt = now;
      return isAllowed;
    } catch {
      return true;
    }
  }

  #id() {
    const id = this.#database.readText(KEY) || this.#createId();
    this.#database.writeText(KEY, id);
    return id;
  }
}
