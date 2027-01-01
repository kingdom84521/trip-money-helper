import { currentTrip } from '../../../../entities/trip/index.js';
import { connectBox } from '../../../../features/connect-google/index.js';
import { keepAddress, openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { copyText } from '../../../../shared/lib/index.js';
import { button, muted, pageHeader, qrCode, showToast } from '../../../../shared/ui/index.js';

const copy = url => async () => showToast((await copyText(url)) ? '已經複製了。' : '沒有複製到，請再按一次。');

/** 「只有我」的團變成一起的團。做完這一頁就是 QR code。 */
async function invite(page) {
  const isDone = await page.run(async () => {
    const trip = await api.trips.invite(currentTrip.id);
    currentTrip.select(trip.id); // 原本的那一團已經不在了
  });
  if (!isDone) return;
  if (!currentTrip.info.me) return openTrip(page, currentTrip.id); // 名字沒有填進去，要先問
  keepAddress();
  page.set({ isInviting: true });
}

function inviteIfReady(page) {
  if (currentTrip.info.solo && api.account.isConnected) invite(page);
  else api.account.prepare();
}

const shareView = ({ state }) => {
  const url = currentTrip.shareLink();
  return [
    qrCode(url, '分享的 QR code'),
    muted(`掃了就能加入，只給同團的人。${state.isInviting ? '你之前記的花費還是只有你看得到。' : ''}`),
    button('複製分享連結', copy(url))
  ];
};

function soloView(page) {
  if (!api.account.isConnected)
    return connectBox(page, {
      title: '先連接 Google',
      text: '紀錄存在 Google，才能找朋友一起。只會碰這個 app 建立的檔案。',
      onConnected: () => invite(page)
    });
  return page.error ? button('再試一次', () => invite(page), { kind: 'go' }) : muted('準備中');
}

/** 一起的團是分享，只有自己的團是找朋友一起，按下去就變成一起的團。 */
export const shareTripPage = {
  name: 'share-trip',
  start: () => ({ isInviting: currentTrip.info.solo === true }),
  onShow: inviteIfReady,
  render: page => ({
    header: pageHeader(page, page.state.isInviting ? '找朋友一起' : '分享這團'),
    main: currentTrip.info.solo ? soloView(page) : shareView(page)
  })
};
