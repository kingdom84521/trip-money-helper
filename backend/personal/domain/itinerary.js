import { toMinutes } from '../../common/dates.js';

/**
 * 行程的時間，以及落後時重新排後面的時間。打勾的時間就是離開那裡的時間。
 *   還沒到原本要離開的時間，就不會提早離開（怕店還沒開）。
 *   可以休息的地方（rest）會先縮短，用來追回時間；其他地方照原本要待的時間。
 *   搭車一定是時刻表上的班次，挑最早到的那一班。跟原本差不到 3 分鐘就搭原本的那一班。
 */
export const StepKind = Object.freeze({ STOP: 'stop', HOME: 'home', VIA: 'via' });

const SAME_TRAIN_MINUTES = 3;
const LATER_TRAINS = 2;

const byDeparture = (a, b) => a.dep - b.dep;
const byArrival = (a, b) => a.arr - b.arr || b.dep - a.dep;

/** 同一天經過兩次的地方，key 後面加（第 2 次），記消費時才分得出來。 */
export function withKeys(steps) {
  const seen = {};
  return steps.map((step, index) => {
    const label = step.label || step.name;
    seen[label] = (seen[label] || 0) + 1;
    const key = seen[label] > 1 ? `${label}（第 ${seen[label]} 次）` : label;
    return { ...step, label, key, next: steps[index + 1]?.name };
  });
}

/** 「9:03 07|10:00」變成 [543, 547, 600]。 */
const parseDepartures = text =>
  text.split('|').flatMap(part => {
    const [hour, minutes] = part.split(':');
    return minutes.split(' ').map(minute => hour * 60 + Number(minute));
  });

function trainsBetween(rides, date, from, to) {
  return rides
    .filter(ride => ride.date === date && ride.from === from && ride.to === to)
    .flatMap(ride => parseDepartures(ride.times).map(dep => ({ dep, arr: dep + ride.min, type: ride.type })))
    .sort(byDeparture);
}

function chooseRide(trains, leave, walkMinutes) {
  const catchable = trains.filter(train => train.dep >= leave);
  if (catchable.length) {
    const best = [...catchable].sort(byArrival)[0];
    const later = catchable.filter(train => train.dep > best.dep).slice(0, LATER_TRAINS);
    return { ...best, later: later.map(train => train.dep) };
  }
  return trains.length ? { none: true } : { dep: leave, arr: leave + walkMinutes, later: [] };
}

export const lastMarkedIndex = (steps, marks) => steps.reduce((last, step, index) => (marks[step.key] ? index : last), -1);

class Rescheduler {
  constructor({ date, steps, marks, now, rides }) {
    Object.assign(this, { date, steps, marks, now, rides });
    this.last = lastMarkedIndex(steps, marks);
    this.current = steps.findIndex((step, index) => index > this.last && step.kind !== StepKind.VIA);
    this.arrival = null;
    this.delay = null; // 上一站離開的時間比原本晚多少，沒有寫要走多久時用
    this.stranded = false; // 後面沒有車了，之後的時間都算不出來
  }

  run() {
    return this.steps.map((step, index) => this.#next(step, index));
  }

  #next(step, index) {
    const plan = toMinutes(step.time);
    const stay = Math.round((step.stay || 0) * 60);
    const at = this.#arriveAt(plan, index);
    const leave = at === null || step.end ? null : this.#leaveAt(step, index, { at, plan, stay });
    const ride =
      step.to && leave !== null
        ? chooseRide(trainsBetween(this.rides, this.date, step.name, step.to), leave, step.min || 0)
        : null;
    if (ride?.none) this.stranded = true;
    this.arrival = this.#nextArrival(step, leave, ride);
    if (leave !== null && plan !== null) this.delay = leave - plan - stay;
    return { plan, at, leave, ride };
  }

  #arriveAt(plan, index) {
    if (this.stranded) return null;
    const isPast = index <= this.last;
    if (!isPast && this.arrival !== null) return this.arrival;
    return plan === null || isPast || this.delay === null ? plan : plan + Math.max(0, this.delay);
  }

  #leaveAt(step, index, times) {
    const marked = this.marks[step.key];
    const leave = marked ? toMinutes(marked) : this.#plannedLeave(step, index, times);
    const isLate = index === this.current && this.now !== null && this.now > leave;
    return isLate ? this.now : leave;
  }

  #plannedLeave(step, index, { at, plan, stay }) {
    if (index < this.last) return plan + stay;
    if (step.kind === StepKind.VIA) {
      const isCloseToPlan = plan !== null && plan >= at && plan - at <= SAME_TRAIN_MINUTES;
      return isCloseToPlan ? plan : at;
    }
    return Math.max(at + (step.rest ? 0 : stay), plan === null ? 0 : plan + stay);
  }

  #nextArrival(step, leave, ride) {
    if (leave === null || this.stranded) return null;
    if (ride) return ride.arr;
    return step.min || step.min === 0 ? leave + Math.round(step.min) : null;
  }
}

/** now 是現在幾分；不照現在的時間排就是 null。回傳每一站的 { plan 原本幾點到, at 幾點到, leave 幾點離開, ride }。 */
export const schedule = options => new Rescheduler(options).run();

/**
 * 現在在哪一站。打勾是離開那裡了，還沒打勾就是還在那裡；離開之後、還沒到下一站以前，算在剛離開的那一站。
 * 整天都沒有打勾，就只看時間。
 */
export function currentStepKey({ date, steps, marks, now, rides, isFollowing }) {
  const last = lastMarkedIndex(steps, marks);
  const isTracking = last >= 0 || isFollowing;
  const current = steps.findIndex((step, index) => index > last && step.kind !== StepKind.VIA);
  const times = schedule({ date, steps, marks, now: isTracking ? now : null, rides });
  const reached = times.reduce((found, time, index) => {
    const at = isTracking || time.plan === null ? time.at : time.plan;
    const isAhead = isTracking && current >= 0 && index > current;
    return index > last && at !== null && at <= now && !isAhead ? index : found;
  }, last);
  return reached < 0 ? '' : steps[reached].key;
}
