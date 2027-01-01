import { toClock } from '../../common/dates.js';
import { currentStepKey, lastMarkedIndex, schedule, StepKind, withKeys } from '../domain/itinerary.js';
import { matchPlaces, PlaceSource } from '../domain/location-match.js';
import { isPending } from '../domain/purchase.js';

const LATE_MINUTES = 5;
const unique = list => [...new Set(list)];

/** 行程：每天的每一站、打勾、落後時重新排，以及現在在哪裡。行程要在試算表改，這裡只看和打勾。 */
export class ItineraryService {
  #contexts;
  #locks;
  #marks;
  #clock;
  #following = new Set(); // 正在照現在的時間重新排的日子

  constructor({ contexts, locks, marks, clock }) {
    this.#contexts = contexts;
    this.#locks = locks;
    this.#marks = marks;
    this.#clock = clock;
  }

  /** 有哪些日子。沒有行程的團，用記帳的日子和今天。 */
  days(tripId) {
    const { trip, state, items, entries } = this.#contexts.of(tripId);
    const planned = [...(state.plan || []).map(day => day.date), ...items.map(item => item.date).filter(Boolean)];
    const isOpenEnded = !planned.length || trip.solo;
    return unique(isOpenEnded ? [...planned, ...entries.map(entry => entry.date), this.#clock.today()] : planned).sort();
  }

  /** 有沒有行程助手：鎖定了，而且那一天到了。 */
  isAssisted(tripId, date) {
    return this.#clock.isOpen(date) && this.#locks.isAssisted(tripId, date);
  }

  isPlanned(tripId, date) {
    return (this.#contexts.of(tripId).state.plan || []).some(day => day.date === date);
  }

  /** 鎖定了的照鎖定的那一份，沒有鎖定就是試算表現在的。 */
  steps(tripId, date) {
    return withKeys(this.#locks.dayOf(tripId, date).steps);
  }

  /** 一天的樣子：每一站的時間、有沒有打勾、在那裡花的和要買的。 */
  day(tripId, date) {
    const { entries, items } = this.#contexts.of(tripId);
    const steps = this.steps(tripId, date);
    const marks = this.#marksOn(tripId, date);
    const times = this.#schedule(tripId, date, this.isFollowing(tripId, date) ? this.#clock.minutes() : null);
    const purchases = items.filter(item => item.date === date);
    return {
      date,
      isToday: date === this.#clock.today(),
      isAssisted: this.isAssisted(tripId, date),
      steps: steps.map((step, index) => ({
        ...step,
        times: times[index],
        isDone: Boolean(marks[step.key]),
        isLate: !marks[step.key] && times[index].at !== null && times[index].plan !== null && times[index].at > times[index].plan,
        entries: entries.filter(entry => entry.date === date && entry.stop === step.key),
        purchases: purchases.filter(item => item.stop === step.key)
      })),
      purchases,
      pending: purchases.filter(isPending),
      unplaced: purchases.filter(item => !steps.some(step => step.key === item.stop)),
      delay: this.#delay(tripId, date, times)
    };
  }

  step(tripId, date, key) {
    return this.day(tripId, date).steps.find(step => step.key === key) || null;
  }

  isFollowing(tripId, date) {
    return date === this.#clock.today() && this.#following.has(`${tripId} ${date}`);
  }

  setFollowing(tripId, date, isFollowing) {
    if (isFollowing) this.#following.add(`${tripId} ${date}`);
    else this.#following.delete(`${tripId} ${date}`);
  }

  /** 打勾就是離開那裡了。今天記現在的時間，其他天記預定離開的時間。 */
  toggle(tripId, date, key) {
    const step = this.step(tripId, date, key);
    const { leave } = step.times;
    const planned = leave === null ? step.time || '00:00' : toClock(leave);
    const time = date === this.#clock.today() ? toClock(this.#clock.minutes()) : planned;
    this.#marks.set(tripId, date, key, step.isDone ? '' : time);
  }

  /** 忘了打勾，其實早就離開了：記成預定離開的時間。 */
  markOnTime(tripId, date, key) {
    const index = this.steps(tripId, date).findIndex(step => step.key === key);
    this.#marks.set(tripId, date, key, toClock(this.#schedule(tripId, date, null)[index].leave));
  }

  /** 看打勾和時間，現在在哪一站。要鎖定了、而且只有今天才知道（解除時間限制時，後面的日子也當作今天）。 */
  currentStop(tripId, date) {
    const today = this.#clock.today();
    if (!this.isAssisted(tripId, date)) return '';
    if (date !== today && !(this.#clock.isUnlocked && date > today)) return '';
    return currentStepKey({
      date,
      steps: this.steps(tripId, date),
      marks: this.#marksOn(tripId, date),
      now: this.#clock.minutes(),
      rides: this.#locks.dayOf(tripId, date).rides,
      isFollowing: this.isFollowing(tripId, date)
    });
  }

  /** 用手機的位置找附近的點：這天的行程，加上想去的餐廳和活動。 */
  locate(tripId, date, { position, accuracy }) {
    const { state } = this.#contexts.of(tripId);
    const steps = this.steps(tripId, date);
    const times = this.#schedule(tripId, date, null);
    const planned = steps.map((step, index) => ({
      key: step.key,
      name: step.key,
      source: PlaceSource.ITINERARY,
      position: step.position || null,
      isFromGoogle: step.isFromGoogle,
      from: times[index].at ?? undefined,
      to: times[index].leave ?? undefined
    }));
    const names = new Set(steps.map(step => step.label));
    const wished = (state.places || [])
      .filter(place => !names.has(place.name))
      .map(place => ({ ...place, key: place.name, source: PlaceSource.WISHLIST }));
    return matchPlaces({ places: [...planned, ...wished], position, accuracy, now: this.#clock.minutes() });
  }

  hasPositions(tripId, date) {
    if (!this.isAssisted(tripId, date)) return false;
    const { state } = this.#contexts.of(tripId);
    return this.steps(tripId, date).some(step => step.position) || (state.places || []).some(place => place.position);
  }

  /** 過了該離開的時間還沒打勾，就問要不要重新排。車站不問，坐車的時候不用一直打勾。 */
  #delay(tripId, date, times) {
    if (date !== this.#clock.today() || !this.isAssisted(tripId, date)) return null;
    const steps = this.steps(tripId, date);
    if (!steps.length) return null;
    const end = times[times.length - 1];
    if (this.isFollowing(tripId, date)) {
      const over = end.at !== null && end.plan !== null ? Math.max(0, end.at - end.plan) : 0;
      return { isFollowing: true, minutes: over, step: steps[steps.length - 1] };
    }
    const last = lastMarkedIndex(steps, this.#marksOn(tripId, date));
    const index = steps.findIndex((step, i) => i > last && step.kind !== StepKind.VIA && !step.end);
    const leave = this.#schedule(tripId, date, null)[index]?.leave ?? null;
    const minutes = leave === null ? 0 : this.#clock.minutes() - leave;
    return minutes < LATE_MINUTES ? null : { isFollowing: false, minutes, step: steps[index] };
  }

  #schedule(tripId, date, now) {
    const { rides } = this.#locks.dayOf(tripId, date);
    return schedule({ date, steps: this.steps(tripId, date), marks: this.#marksOn(tripId, date), now, rides });
  }

  /** 沒有行程助手的日子，當作都沒有打勾。 */
  #marksOn(tripId, date) {
    return this.isAssisted(tripId, date) ? this.#marks.on(tripId, date) : {};
  }
}
