import { currentTrip } from '../../../entities/trip/index.js';
import { api } from '../../../shared/api/index.js';
import { dataChanged } from '../../../shared/lib/index.js';
import { checkNotice, noticeState, NoticeState, rememberTripUrl } from '../../../entities/notice/index.js';

const HOME = 'itinerary';
const NOTICE_WAIT_MS = 3000;

const updateAddress = () => history.replaceState(history.state, '', currentTrip.address);

function selectTrip(id) {
  currentTrip.select(id);
  api.trips.query.touch(id);
  document.title = currentTrip.info.title;
  updateAddress();
}

/** 在背後換成最新的資料。連不上就先看上次的。 */
async function refreshInBackground(id) {
  try {
    await api.trips.query.refresh(id);
    dataChanged.send();
  } catch {
    /* 畫面上面會寫沒有網路 */
  }
  if (currentTrip.id === id) checkNotice(currentTrip.id);
}

export function chooseMember(name) {
  api.trips.query.chooseMember(currentTrip.id, name);
  updateAddress();
  rememberTripUrl(currentTrip.id);
}

/** 瀏覽器還沒回答通知的狀態時，等它一下。 */
async function shouldAskNotice() {
  if (!currentTrip.info.first) return false;
  api.trips.query.finishWelcome(currentTrip.id); // 只問一次
  if (noticeState(currentTrip.id) === NoticeState.UNKNOWN)
    await Promise.race([checkNotice(currentTrip.id), new Promise(resolve => setTimeout(resolve, NOTICE_WAIT_MS))]);
  return [NoticeState.ASK, NoticeState.INSTALL].includes(noticeState(currentTrip.id));
}

/**
 * 進到這一團之前還沒決定的事，一件一件問：我是誰、私人的帳存在哪裡、要不要通知。都決定了就看行程。
 * navigation 是可以 reset 的東西（這一頁或整個畫面），landing 是最後要到哪一頁。
 */
export async function continueOpening(navigation, landing = HOME) {
  const { id, info, context } = currentTrip;
  if (!info.solo) {
    if (!context.members.includes(info.me)) return navigation.reset('member');
    if (api.trips.query.needsStorageChoice(id)) return navigation.reset('storage');
    if ((await shouldAskNotice()) && currentTrip.id === id) return navigation.reset('notice-welcome');
  }
  return currentTrip.id === id && navigation.reset(landing);
}

/** 打開一團。先用上次的資料打開畫面，再在背後換成最新的；第一次打開要等讀到資料。 */
export async function openTrip(navigation, id, { landing, slot = null } = {}) {
  selectTrip(id);
  if (api.account.isConnected) api.account.prepare(); // 在團裡記帳時，也要能更新權限
  if (!currentTrip.context.isLoaded) return navigation.reset('loading', { id, landing, slot });
  const { members } = currentTrip.context;
  if (members[slot] && currentTrip.info.me !== members[slot]) chooseMember(members[slot]);
  if (currentTrip.info.me) rememberTripUrl(currentTrip.id);
  refreshInBackground(id);
  return continueOpening(navigation, landing);
}
