const TIME_ZONE = 'America/Los_Angeles'; // Google 照這個時區算每個月
const KEY = 'placeLookups';

const monthOf = now => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' }).format(now);

/** 整個網站一起用的額度：每個月免費問位置的次數。快用完就不再問，才不會收到帳單。 */
export class PlaceBudget {
  #storage;
  #limit;
  #now;

  constructor({ storage, limit, now = Date.now }) {
    this.#storage = storage;
    this.#limit = limit;
    this.#now = now;
  }

  /** 想問 count 次，回傳可以問幾次。先扣再問，就算沒有問成也不會超過。 */
  async take(count) {
    const month = monthOf(this.#now());
    const last = await this.#storage.get(KEY);
    const used = last?.month === month ? last.used : 0;
    const allowed = Math.max(0, Math.min(count, this.#limit - used));
    if (allowed) await this.#storage.put(KEY, { month, used: used + allowed });
    return allowed;
  }
}
