import { api } from '../../../shared/api/index.js';

let goOn = null;

/** 用 app 之前要先問的：手機的權限、紀錄要存在哪裡。問過的就不再問。都問完了就做 next。 */
export function firstSteps(navigation, next) {
  goOn = next;
  return nextStep(navigation);
}

/** navigation 是可以 reset 的東西（這一頁或整個畫面）。 */
export function nextStep(navigation) {
  const isNew = !api.preferences.isIntroduced && !api.trips.list().length;
  if (isNew) return navigation.reset('hello');
  if (api.account.needsChoice) return navigation.reset('storage');
  return goOn();
}
