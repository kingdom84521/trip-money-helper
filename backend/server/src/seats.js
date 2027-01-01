export const LEASE_MS = 120_000; // 多久沒有消息就當作關掉了
const CROWDED = 0.5;

/** 一種用法（自己記帳或一起記帳）同時使用的人數。id 是每支手機自己產生的代號，isInside 是剛剛還在用的人，滿了也不會趕出去。 */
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
    return { isAllowed, isCrowded: this.#isCrowded };
  }

  /** 現在沒有在用這一種的人，讓出位子，只看還進不進得去。 */
  look(id) {
    this.#until.delete(id);
    this.#clearEmpty();
    return { isAllowed: this.#until.size < this.#limit, isCrowded: this.#isCrowded };
  }

  get #isCrowded() {
    return this.#until.size >= this.#limit * CROWDED;
  }

  #clearEmpty() {
    for (const [id, until] of this.#until) if (until <= this.#now()) this.#until.delete(id);
  }
}
