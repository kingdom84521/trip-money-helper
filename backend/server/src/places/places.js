const KEEP_MS = 30 * 86_400_000; // Google 規定座標最多存 30 天，代號可以一直留著
const MAX_AT_ONCE = 20; // 一次問太多會讀很久，剩下的下一分鐘再問

/**
 * 問過的地點。key 是要找的文字，每個地點記 { id, position, until }，id 空的就是 Google 地圖找不到。
 * 代號一加進行程就先找，才能早點知道找不到；座標到了那天才問。
 */
export class Places {
  #gateway;
  #budget;
  #now;
  #known;

  /** budget(count) 回傳這次可以問幾個位置。 */
  constructor({ gateway, budget, now, known = {} }) {
    this.#gateway = gateway;
    this.#budget = budget;
    this.#now = now;
    this.#known = known;
  }

  /** 要存下來的內容，過期的座標不留。 */
  get saved() {
    const entries = Object.entries(this.#known).map(([text, { id, position, until }]) => [
      text,
      until > this.#now() ? { id, position, until } : { id }
    ]);
    return Object.fromEntries(entries);
  }

  /** wanted 是 placeQuery 的結果。沒有成功的下次再問，不影響記帳。 */
  async find(wanted) {
    if (!this.#gateway.isReady) return;
    wanted.filter(({ id, text }) => id && !this.#known[text]).forEach(({ id, text }) => this.#remember(text, { id }));
    const missing = wanted.filter(({ text, position }) => !position && !this.#known[text]).map(({ text }) => text);
    await this.#inBatch(missing, async text => this.#remember(text, { id: await this.#gateway.findId(text) }));
  }

  async locate(wanted) {
    await this.find(wanted);
    if (!this.#gateway.isReady) return;
    const missing = [...new Set(wanted.map(({ text }) => text))].filter(text => this.#needsPosition(text)).slice(0, MAX_AT_ONCE);
    if (!missing.length) return;
    const allowed = missing.slice(0, await this.#budget(missing.length));
    await this.#inBatch(allowed, async text => {
      const { id } = this.#known[text];
      const position = await this.#gateway.locate(id);
      this.#remember(text, position ? { id, position, until: this.#now() + KEEP_MS } : { id: '' });
    });
  }

  /** 找得到就是 { lat, lng }，還沒問或找不到就是 null。 */
  positionOf({ text, position }) {
    const known = this.#known[text];
    return position ?? (known?.until > this.#now() ? known.position : null);
  }

  /** 給手機自己留著的樣子。 */
  describe(query) {
    if (this.isMissing(query)) return { isMissing: true };
    const position = this.positionOf(query);
    if (position) return { position };
    return this.#known[query.text] ? { isFound: true } : {};
  }

  /** 問過了，而且 Google 地圖找不到。 */
  isMissing({ text, position }) {
    return !position && this.#known[text]?.id === '';
  }

  #needsPosition(text) {
    const known = this.#known[text];
    return Boolean(known?.id) && !(known.until > this.#now());
  }

  #remember(text, details) {
    this.#known = { ...this.#known, [text]: details };
  }

  async #inBatch(texts, work) {
    const batch = [...new Set(texts)].slice(0, MAX_AT_ONCE);
    await Promise.allSettled(batch.map(work));
  }
}
