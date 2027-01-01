import { compareSteps, findIssues } from '../domain/plan-lock.js';

/**
 * 鎖定那一天的行程。鎖定的那一份才有行程助手：打勾、照現在的時間重新排、自動知道在哪裡花的。
 * 只有開團的人可以鎖定，「只有我」的團就是自己。
 */
export class PlanLockService {
  #contexts;
  #locks;
  #ledger;
  #places;
  #clock;
  #kept = new Map(); // 看過改了什麼，選了先不要的

  constructor({ contexts, locks, ledger, places, clock }) {
    this.#contexts = contexts;
    this.#locks = locks;
    this.#ledger = ledger;
    this.#places = places;
    this.#clock = clock;
  }

  isLocked(tripId, date) {
    return Boolean(this.#lockOf(tripId, date));
  }

  canLock(tripId) {
    const { trip } = this.#contexts.of(tripId);
    return Boolean(trip.solo || trip.owner) && this.#isSupported(tripId);
  }

  /** 有沒有行程助手。還沒搬到新後端的團不能鎖定，跟以前一樣每天都有。 */
  isAssisted(tripId, date) {
    return this.isLocked(tripId, date) || !this.#isSupported(tripId);
  }

  /** 那一天要照哪一份行程：鎖定的那一份，沒有鎖定就是試算表現在的。 */
  dayOf(tripId, date) {
    return this.#withPositions(tripId, this.#lockOf(tripId, date) ?? this.#currentDay(tripId, date));
  }

  /** 鎖定之後試算表改了什麼：{ added, removed }。沒有改，或是選過先不要，就是 null。 */
  change(tripId, date) {
    const locked = this.#lockOf(tripId, date);
    if (!locked || !this.canLock(tripId)) return null;
    const { steps } = this.#currentDay(tripId, date);
    return this.#kept.get(`${tripId} ${date}`) === JSON.stringify(steps) ? null : compareSteps(locked.steps, steps);
  }

  /** 先不要換，照鎖定的那一份。之後又改了會再問。 */
  keep(tripId, date) {
    this.#kept.set(`${tripId} ${date}`, JSON.stringify(this.#currentDay(tripId, date).steps));
  }

  /** 鎖定之前要注意的地方：[{ label, problem }]。 */
  issues(tripId, date) {
    return findIssues(this.#withPositions(tripId, this.#currentDay(tripId, date)));
  }

  stepCount(tripId, date) {
    return this.#currentDay(tripId, date).steps.length;
  }

  /** 照試算表現在的樣子鎖定。鎖定過的就換成新的，打的勾會留著。 */
  async lock(tripId, date) {
    const { trip } = this.#contexts.of(tripId);
    if (!trip.solo) return this.#ledger.lockDay(tripId, date, trip.owner);
    this.#locks.save(tripId, { ...this.#locks.of(tripId), [date]: this.#currentDay(tripId, date) });
    this.findPlaces(tripId).catch(() => {}); // 鎖定的是今天的話，馬上要用
    return undefined;
  }

  async unlock(tripId, date) {
    const { trip } = this.#contexts.of(tripId);
    if (!trip.solo) return this.#ledger.unlockDay(tripId, date, trip.owner);
    const { [date]: removed, ...others } = this.#locks.of(tripId);
    return this.#locks.save(tripId, others);
  }

  /** 去問還不知道的地點。一起的團由後端問。 */
  async findPlaces(tripId) {
    const { trip, state } = this.#contexts.of(tripId);
    if (!trip.solo) return;
    const locked = Object.values(this.#locks.of(tripId)).flatMap(day => day.steps);
    const find = [...(state.plan || []).flatMap(day => day.steps), ...locked];
    await this.#places.refresh({ find, locate: this.#lockOf(tripId, this.#clock.today())?.steps ?? [] });
  }

  /** 「只有我」的團變成一起的團，鎖定過的那幾天也跟著鎖定。沒有成功的再鎖定一次就好。 */
  async moveTrip(from, to) {
    const days = Object.keys(this.#locks.of(from));
    this.#locks.remove(from);
    for (const date of days) await this.lock(to, date).catch(() => {});
  }

  #withPositions(tripId, day) {
    return this.#contexts.of(tripId).trip.solo ? { ...day, steps: this.#places.describe(day.steps) } : day;
  }

  #isSupported(tripId) {
    const { trip, state } = this.#contexts.of(tripId);
    return Boolean(trip.solo || state.locks);
  }

  #lockOf(tripId, date) {
    const { trip, state } = this.#contexts.of(tripId);
    return (trip.solo ? this.#locks.of(tripId) : (state.locks ?? {}))[date] ?? null;
  }

  #currentDay(tripId, date) {
    const { state } = this.#contexts.of(tripId);
    return {
      steps: (state.plan || []).find(day => day.date === date)?.steps ?? [],
      rides: (state.rides || []).filter(ride => ride.date === date)
    };
  }
}
