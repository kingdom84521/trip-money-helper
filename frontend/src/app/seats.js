import { api } from '../shared/api/index.js';
import { fullNotice } from './full-notice.js';

const KEEP_EVERY_MS = 60_000;
const RETRY_EVERY_MS = 15_000;

/** 每隔一段時間，還有每次回到 app 的時候做一次。做完回傳 true 就停。 */
function repeat(work, everyMs) {
  let isBusy = false;
  const run = async () => {
    if (isBusy || document.hidden) return;
    isBusy = true;
    if (await work()) stop();
    isBusy = false;
  };
  const timer = setInterval(run, everyMs);
  const stop = () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', run);
  };
  document.addEventListener('visibilitychange', run);
}

/** 滿了就擋住，等到有空位。 */
function waitOutside(root) {
  root.replaceChildren(fullNotice());
  return new Promise(resolve => {
    const tryAgain = async () => {
      const isAllowed = await api.seats.take();
      if (isAllowed) resolve();
      return isAllowed;
    };
    repeat(tryAgain, RETRY_EVERY_MS);
  });
}

/** 一打開就先問還有沒有位子。 */
export async function enter(root) {
  if (!(await api.seats.take())) await waitOutside(root);
}

/** 使用中一直保留位子。離開太久又滿了的話，要等到有空位才能再用。 */
export function keepSeat(root) {
  const keep = async () => {
    if (await api.seats.take()) return false;
    waitOutside(root).then(() => location.reload()); // 重新整理會回到剛才那一頁
    return true;
  };
  repeat(keep, KEEP_EVERY_MS);
}
