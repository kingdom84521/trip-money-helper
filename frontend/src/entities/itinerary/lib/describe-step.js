import { formatDuration, toClock } from '../../../shared/api/index.js';

const UNDECIDED = '還沒決定';
const MINUTES_PER_HOUR = 60;

function rideText({ way, to, note }, ride) {
  if (ride.none) return `${way}到${to}，這個時間已經沒有車了`;
  const type = ride.type && !(note || '').includes(ride.type) ? `（${ride.type}）` : '';
  return `${way} ${formatDuration(ride.arr - ride.dep)}，${toClock(ride.dep)} 開，${toClock(ride.arr)} 到${to}${type}`;
}

function howToLeave(step, ride) {
  if (step.way === UNDECIDED) return '怎麼去下一站還沒決定';
  if (step.to && ride) return rideText(step, ride);
  if (!step.way) return '';
  const minutes = step.min || step.min === 0 ? ` ${formatDuration(step.min)}` : '';
  return `${step.way}${minutes}${step.next ? `到${step.next}` : ''}`;
}

/** 一站要寫的每一行：備註、雨天備案、待多久、怎麼去下一站。 */
export function describeStep(step) {
  const { ride } = step.times;
  return [
    step.note,
    step.rain && `雨天：${step.rain}`,
    step.stay > 0 && `待 ${formatDuration(Math.round(step.stay * MINUTES_PER_HOUR))}`,
    howToLeave(step, ride),
    ride?.later?.length > 0 && `下一班 ${ride.later.map(toClock).join('、')}`
  ].filter(Boolean);
}
