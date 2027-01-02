import { RequestError } from '../errors.js';

/**
 * 鎖定的行程：那一天鎖定的時候長什麼樣子。行程助手（打勾、重新排、自動知道在哪裡花的）都照這一份，
 * 之後有人改試算表也不會突然變。只有開團的人可以鎖定。
 */
export class Locks {
  #ledger;
  #days;
  #isOwner;

  /** days 是 { 日期: { steps, rides } }。isOwner 看手機送來的是不是開團的人的通行碼。 */
  constructor({ ledger, days = {}, isOwner }) {
    this.#ledger = ledger;
    this.#days = days;
    this.#isOwner = isOwner;
  }

  /** 要存下來的內容，也是要給網站的。 */
  get saved() {
    return this.#days;
  }

  /** 照試算表現在的樣子鎖定。鎖定過的就換成新的。 */
  lock(date, secret) {
    this.#check(secret);
    const day = this.#ledger.plan().find(each => each.date === date);
    if (!day) throw new RequestError('這天還沒有行程。');
    const rides = this.#ledger.rides().filter(ride => ride.date === date);
    this.#days = { ...this.#days, [date]: { steps: day.steps, rides } };
  }

  unlock(date, secret) {
    this.#check(secret);
    const { [date]: removed, ...others } = this.#days;
    this.#days = others;
  }

  #check(secret) {
    if (!this.#isOwner(secret)) throw new RequestError('只有開團的人可以鎖定行程。');
  }
}
