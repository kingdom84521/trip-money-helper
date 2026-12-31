import { currentTrip } from '../../../../entities/trip/index.js';
import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { GUIDE_URL } from '../../../../shared/config/index.js';
import { copyText, h } from '../../../../shared/lib/index.js';
import {
  box,
  button,
  heading,
  linkButton,
  muted,
  pageHeader,
  qrCode,
  showToast,
  textField
} from '../../../../shared/ui/index.js';

const copy = url => async () => showToast((await copyText(url)) ? '已經複製了。' : '沒有複製到，請再按一次。');
const shareCode = url => [qrCode(url, '分享的 QR code'), button('複製分享連結', copy(url))];

/** 只是給人看：分享公開的試算表，裡面只有行程。 */
function viewOnlyBox(page) {
  const url = api.sheetLinks.itinerary(currentTrip.info);
  const connect = () => page.run(() => api.connection.connect(currentTrip.id));
  return box(
    heading('給別人看'),
    url && shareCode(url),
    h('p', {}, '打開公開的試算表，按右上角的「共用」。裡面只有行程，別人看不到我的花費和代購。'),
    url
      ? linkButton('打開公開的試算表', url)
      : button(page.isBusy ? '連接中' : '先連接 Google 試算表', connect, { disabled: page.isBusy })
  );
}

/** 要一起分帳：在公開的試算表裝好 Apps Script，就變成一起的團。 */
function togetherBox(page) {
  const turn = async () => {
    const isDone = await page.run(async () => {
      const trip = await api.trips.turnShared(currentTrip.id, page.state.link);
      currentTrip.select(trip.id); // 原本的那一團已經不在了
    });
    if (isDone) openTrip(page, currentTrip.id);
  };
  return box(
    heading('一起分帳'),
    h('p', {}, '在公開的試算表照說明設定，再把它給你的網址貼在這裡。我的花費和代購還是只有自己看得到。'),
    linkButton('看怎麼設定試算表', GUIDE_URL),
    textField('試算表給你的網址', {
      id: 'link',
      value: page.state.link,
      maxlength: '500',
      placeholder: 'https://',
      onType: link => page.type({ link })
    }),
    button(page.isBusy ? '連接中' : '變成一起的團', turn, { kind: 'go', disabled: page.isBusy })
  );
}

export const shareTripPage = {
  name: 'share-trip',
  start: () => ({ link: '' }),
  onShow: () => api.account.prepare(),
  render: page => ({
    header: pageHeader(page, '分享這團'),
    main: currentTrip.info.solo
      ? [viewOnlyBox(page), togetherBox(page)]
      : [shareCode(currentTrip.shareLink()), muted('掃了就能加入，只給同團的人。')]
  })
};
