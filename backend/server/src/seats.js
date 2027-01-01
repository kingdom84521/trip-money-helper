export const LEASE_MS = 120_000; // 多久沒有消息就當作關掉了
const CROWDED = 0.5;

/** 同時使用的人數。id 是每支手機自己產生的代號，isInside 是剛剛還在用的人，滿了也不會趕出去。 */
export class Seats {
  #limit;
  #now;
  #until = new Map();

  constructor({ limit, now = Date.now }) {
    this.#limit = limit;
    this.#now = now;
  }

  take(id, isInside) {
    this.#clearEmpty();
    const isAllowed = isInside || this.#until.has(id) || this.#until.size < this.#limit;
    if (isAllowed) this.#until.set(id, this.#now() + LEASE_MS);
    return { isAllowed, isCrowded: this.#until.size >= this.#limit * CROWDED };
  }

  #clearEmpty() {
    for (const [id, until] of this.#until) if (until <= this.#now()) this.#until.delete(id);
  }
}
