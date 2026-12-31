import { minutesOfDay, toDateText } from '../../common/dates.js';

/** 現在是哪一天、幾點，以及哪些日子已經可以記。還沒到那天的行程不能打勾，也不能記帳；開發人員模式全部解開。 */
export class Clock {
  #now;
  #isUnlocked;

  constructor({ now = Date.now, isUnlocked = () => false } = {}) {
    this.#now = now;
    this.#isUnlocked = isUnlocked;
  }

  now() {
    return this.#now();
  }

  today() {
    return toDateText(new Date(this.#now()));
  }

  minutes() {
    return minutesOfDay(new Date(this.#now()));
  }

  get isUnlocked() {
    return this.#isUnlocked();
  }

  isOpen(date) {
    return this.isUnlocked || date <= this.today();
  }
}
