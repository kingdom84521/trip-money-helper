import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h, repeat } from '../../../../shared/lib/index.js';
import { button, muted } from '../../../../shared/ui/index.js';

const RETRY_EVERY_MS = 15_000;
let stop = null;

/** 有空位就自動進去。isInterrupted 是用到一半被擋住的，重新整理會回到剛才那一頁。 */
async function enterIfOpen(page) {
  const { id, landing, link, isInterrupted } = page.params;
  if (!(await api.seats.take(api.trips.find(id))) || !page.isShown) return false;
  if (isInterrupted) location.reload();
  else openTrip(page, id, { landing, link });
  return true;
}

/** 這一種用法的人數滿了。別種的團還是可以從「我的團」打開。 */
export const fullPage = {
  name: 'full',
  onShow: page => {
    stop = repeat(() => enterIfOpen(page), RETRY_EVERY_MS);
  },
  onHide: () => stop?.(),
  render: page => {
    const { title, solo } = api.trips.find(page.params.id);
    return {
      look: 'notice',
      main: [
        h('h1', {}, `現在${solo ? '自己' : '一起'}記帳的人太多`),
        h('p', {}, `「${title}」請晚一點再打開。`),
        muted('有空位會自動進去。'),
        button('我的團', () => page.reset('trips'))
      ]
    };
  }
};
