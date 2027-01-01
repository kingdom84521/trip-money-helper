const ASK_AGAIN_MS = 600_000; // 沒有問到的，十分鐘後再問

const KEEP_MS = 30 * 86_400_000; // Google 規定座標最多存 30 天

const keyOf = ({ map, label }) => `${label}|${map}`;
const requestOf = ({ map, label }) => ({ map, label });

/** 同一個地點只問一次，試算表自己填了座標的不用問。 */
const toAsk = steps => [...new Map(steps.filter(step => !step.position).map(step => [keyOf(step), step])).values()];

/**
 * 「只有我」的團，行程的每一站在地圖上的位置。一起的團由後端查好，跟行程一起送來。
 * 一加進行程就先看 Google 地圖找不找得到，座標到了鎖定的那一天才問。
 */
export class PlaceService {
  #gateway;
  #places;
  #account;
  #clock;
  #last = { wanted: '', at: -Infinity };

  constructor({ gateway, places, account, clock }) {
    this.#gateway = gateway;
    this.#places = places;
    this.#account = account;
    this.#clock = clock;
  }

  /** 每一站加上位置，找不到的也標出來。 */
  describe(steps) {
    const known = this.#places.all();
    return steps.map(step => {
      const { position, until, isMissing } = known[keyOf(step)] ?? {};
      if (step.position) return step;
      if (isMissing) return { ...step, isUnknownPlace: true };
      return until > this.#clock.now() ? { ...step, position, isFromGoogle: true } : step;
    });
  }

  /** find 是所有的站，locate 是今天要用座標的。 */
  async refresh({ find, locate }) {
    this.#forgetOld();
    const { grant } = this.#account.get();
    const known = this.#places.all();
    const needsPosition = step => !known[keyOf(step)]?.position && !known[keyOf(step)]?.isMissing;
    const wanted = { find: toAsk(find).filter(step => !known[keyOf(step)]), locate: toAsk(locate).filter(needsPosition) };
    if (!grant || !(wanted.find.length + wanted.locate.length) || this.#isJustAsked(wanted)) return;
    const answers = await this.#gateway.ask({
      grant,
      find: wanted.find.map(requestOf),
      locate: wanted.locate.map(requestOf)
    });
    const found = Object.entries(wanted)
      .flatMap(([kind, steps]) => steps.map((step, i) => [keyOf(step), answers[kind][i]]))
      .filter(([, answer]) => answer && Object.keys(answer).length)
      .map(([key, answer]) => [key, answer.position ? { ...answer, until: this.#clock.now() + KEEP_MS } : answer]);
    this.#places.save({ ...this.#places.all(), ...Object.fromEntries(found) });
  }

  #isJustAsked(wanted) {
    const text = JSON.stringify(wanted);
    const now = this.#clock.now();
    if (this.#last.wanted === text && now - this.#last.at < ASK_AGAIN_MS) return true;
    this.#last = { wanted: text, at: now };
    return false;
  }

  #forgetOld() {
    const now = this.#clock.now();
    const all = Object.entries(this.#places.all());
    const kept = all.filter(([, { until }]) => !(until <= now));
    if (kept.length < all.length) this.#places.save(Object.fromEntries(kept));
  }
}
