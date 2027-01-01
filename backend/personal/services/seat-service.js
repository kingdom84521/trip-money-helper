const LEASE_MS = 120_000; // 要跟 backend/server/src/seats.js 一樣
const KEY = 'seat';
const OPEN = { isAllowed: true, isCrowded: false };

/** 自己記帳和一起記帳的人數分開算，各有各的上限。只存在手機的團用不到試算表的額度，不算。 */
export const SeatKind = Object.freeze({ SOLO: 'solo', GROUP: 'group', NONE: '' });

/** 試算表的額度是所有人一起用的，所以同時使用的人數有上限。 */
export class SeatService {
  #gateway;
  #database;
  #account;
  #clock;
  #createId;
  #granted = { kind: SeatKind.NONE, at: -Infinity };
  #answers = {};

  constructor({ gateway, database, account, now, createId }) {
    this.#gateway = gateway;
    this.#database = database;
    this.#account = account;
    this.#clock = now;
    this.#createId = createId;
  }

  /** 這一團算哪一種。沒有打開任何一團就不佔位子。 */
  kindOf(trip) {
    if (!trip) return SeatKind.NONE;
    if (!trip.solo) return SeatKind.GROUP;
    return this.#account.isConnected ? SeatKind.SOLO : SeatKind.NONE;
  }

  /** 上次問的時候，這一種是不是滿了。 */
  isFull(trip) {
    return !this.#answerOf(this.kindOf(trip)).isAllowed;
  }

  /** 剛剛才問過，不用再等一次。 */
  isHeldFor(trip) {
    return this.#granted.kind === this.kindOf(trip) && this.#clock() - this.#granted.at < LEASE_MS;
  }

  /** 一起記帳的位子一半以上有人了。 */
  get isCrowded() {
    return this.#answerOf(SeatKind.GROUP).isCrowded;
  }

  /** 回傳可不可以用這一團。一打開和使用中每分鐘都要問。問不到就放行，才不會後端一壞所有人都不能用。 */
  async take(trip) {
    const kind = this.kindOf(trip);
    const now = this.#clock();
    const isInside = this.isHeldFor(trip);
    try {
      this.#answers = await this.#gateway.take({ id: this.#id(), using: kind, isInside });
    } catch {
      this.#answers = {};
    }
    const { isAllowed } = this.#answerOf(kind);
    if (isAllowed) this.#granted = { kind, at: now };
    return isAllowed;
  }

  #answerOf(kind) {
    return this.#answers[kind] ?? OPEN;
  }

  #id() {
    const id = this.#database.readText(KEY) || this.#createId();
    this.#database.writeText(KEY, id);
    return id;
  }
}
