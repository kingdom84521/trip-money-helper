import { StepKind } from './itinerary.js';

/** 鎖定的行程跟試算表現在的行程比，還有鎖定之前要注意什麼。 */
const UNKNOWN_PLACE = 'Google 地圖找不到，在這裡花的要自己選地點。';
const WITHOUT_TIME = '還沒有寫時間，晚到的時候算不出來。';
const WITHOUT_TRAINS = '沒有班次，晚到的時候算不出下一班。';

/** 位置是後來才查到的，不算改過。 */
const contentOf = ({ position, isFromGoogle, isUnknownPlace, ...step }) =>
  JSON.stringify(Object.entries(step).sort(([a], [b]) => a.localeCompare(b)));
const contentsOf = steps => steps.map(contentOf);

/** 第一份有、第二份沒有的地點。同一個地方去兩次的話，少了一次也算。 */
function missingLabels(steps, others) {
  const left = others.map(({ label }) => label);
  return steps
    .map(({ label }) => label)
    .filter(label => {
      const index = left.indexOf(label);
      if (index >= 0) left.splice(index, 1);
      return index < 0;
    });
}

/** 一樣就是 null。不一樣就是多了和少了哪些地點，都是空的就是只改了時間或內容。 */
export function compareSteps(locked, current) {
  if (contentsOf(locked).join() === contentsOf(current).join()) return null;
  return { added: missingLabels(current, locked), removed: missingLabels(locked, current) };
}

/** 一站只說最重要的一個問題。回傳 [{ label, problem }]。 */
export function findIssues({ steps, rides }) {
  const hasTrains = step => rides.some(ride => ride.from === step.name && ride.to === step.to);
  return steps.flatMap(step => {
    if (!step.time) return { label: step.label, problem: WITHOUT_TIME };
    if (step.to && !hasTrains(step)) return { label: step.label, problem: WITHOUT_TRAINS };
    return step.isUnknownPlace && step.kind !== StepKind.VIA ? { label: step.label, problem: UNKNOWN_PLACE } : [];
  });
}
