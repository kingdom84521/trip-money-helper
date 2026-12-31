import { currentTrip } from '../../../entities/trip/index.js';
import { api, SyncState } from '../../../shared/api/index.js';
import { h } from '../../../shared/lib/index.js';
import { box, button, heading } from '../../../shared/ui/index.js';

const MINUTES_PER_HOUR = 60;

/** 「剛剛同步」「3 分鐘前同步」「重新連接」。 */
export function syncText(trip) {
  const { state, minutes } = api.sync.status(trip);
  if (state === SyncState.PHONE_ONLY) return '只存在這支手機';
  if (state === SyncState.SYNCING) return '同步中';
  if (state === SyncState.RECONNECT) return '重新連接';
  if (minutes < 1) return '剛剛同步';
  return minutes < MINUTES_PER_HOUR ? `${minutes} 分鐘前同步` : `${Math.floor(minutes / MINUTES_PER_HOUR)} 小時前同步`;
}

/** 連接 Google，並且把現在這一團的私人記帳存過去。 */
export const connect = page => page.run(() => api.connection.connect(currentTrip.id));

/** 記東西的時候順便更新快過期的權限。要在按下按鈕時呼叫。 */
export const renewInBackground = () => {
  if (navigator.onLine) api.connection.renewIfExpiring(currentTrip.isOpen ? currentTrip.info : null);
};

const explain = text => h('p', {}, text);

/** 第一次用、或是換手機：連接之後把以前的團帶回來。 */
export function restoreBox(page) {
  if (api.account.isConnected) {
    return box(
      heading('沒有找到以前的團'),
      explain('先在原本的手機打開 app，讓它同步一次，再回來找。'),
      button(page.isBusy ? '尋找中' : '再找一次', () => connect(page), { kind: 'go', disabled: page.isBusy })
    );
  }
  return box(
    heading('連接 Google 試算表'),
    explain('以前用過的話，會把自己的團都帶回來。'),
    button(page.isBusy ? '連接中' : '連接', () => connect(page), { kind: 'go', disabled: page.isBusy })
  );
}

/** 私人的記帳要存在自己的試算表，還是只存在這支手機。 */
export const storageBoxes = (page, { onConnected, onPhoneOnly }) => [
  box(
    heading('存在我的試算表'),
    explain('在你自己的 Google 帳號開一份，只有你看得到。有總覽，換手機也不會不見。'),
    button(page.isBusy ? '建立試算表中' : '開一份試算表', async () => (await connect(page)) && onConnected?.(), {
      kind: 'go',
      disabled: page.isBusy
    })
  ),
  onPhoneOnly &&
    box(
      heading('只存在這支手機'),
      explain('不用連接 Google，但是沒有總覽。換手機或清除瀏覽器資料，紀錄就會不見。'),
      button('只存在手機', onPhoneOnly, { disabled: page.isBusy })
    )
];
