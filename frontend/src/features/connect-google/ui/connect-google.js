import { currentTrip } from '../../../entities/trip/index.js';
import { api, SyncState } from '../../../shared/api/index.js';
import { h } from '../../../shared/lib/index.js';
import { box, button, heading } from '../../../shared/ui/index.js';

const MINUTES_PER_HOUR = 60;

/** 「剛剛同步」「3 分鐘前同步」「重新連接」。 */
export function syncText() {
  const { state, minutes } = api.sync.status;
  if (state === SyncState.PHONE_ONLY) return '只存在這支手機';
  if (state === SyncState.SYNCING) return '同步中';
  if (state === SyncState.RECONNECT) return '重新連接';
  if (minutes < 1) return '剛剛同步';
  return minutes < MINUTES_PER_HOUR ? `${minutes} 分鐘前同步` : `${Math.floor(minutes / MINUTES_PER_HOUR)} 小時前同步`;
}

/** 連接 Google，把自己的記帳存過去，以前的團也帶回來。要在按下按鈕時馬上呼叫。 */
export const connect = page => page.run(() => api.connection.connect(currentTrip.isOpen ? currentTrip.info : null));

/** 用這個的那一頁，打開的時候要先 api.account.prepare()。 */
export const connectBox = (page, { title, text, onConnected }) =>
  box(
    heading(title),
    h('p', {}, text),
    button(page.isBusy ? '連接中' : '連接 Google', async () => (await connect(page)) && onConnected?.(), {
      kind: 'go',
      disabled: page.isBusy
    })
  );
