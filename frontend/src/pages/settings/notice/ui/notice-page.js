import { installSteps } from '../../../../features/install-app/index.js';
import {
  checkNotice,
  noticeState,
  NoticeState,
  sendTestNotice,
  turnOffNotice,
  turnOnNotice
} from '../../../../entities/notice/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, note, pageHeader, showToast, switchRow } from '../../../../shared/ui/index.js';

async function sendTest(page) {
  if (await page.run(() => sendTestNotice(currentTrip.id))) showToast('已經送出，等幾秒看看。');
}

function controls(page) {
  const state = noticeState(currentTrip.id);
  if (state === NoticeState.INSTALL) return [h('p', {}, 'iPhone 要先加到主畫面：'), installSteps()];
  if (state === NoticeState.BLOCKED) return note('通知被關掉了，請到手機設定打開這個網站的通知。');
  if (state === NoticeState.NONE) return note('這個瀏覽器不能收通知。');
  if (state === NoticeState.UNKNOWN) return note('讀取中');
  const isOn = state === NoticeState.ON;
  return [
    box(
      switchRow('收錢通知', {
        checked: isOn,
        disabled: page.isBusy,
        onChange: next => page.run(() => (next ? turnOnNotice : turnOffNotice)(currentTrip.id))
      })
    ),
    isOn && button(page.isBusy ? '傳送中' : '試傳一則', () => sendTest(page), { disabled: page.isBusy })
  ];
}

export const noticePage = {
  name: 'notice',
  onShow: async page => {
    await checkNotice(currentTrip.id);
    page.redraw();
  },
  render: page => ({
    header: pageHeader(page, '收錢通知'),
    main: [h('p', {}, '有人給你錢的時候，這支手機會收到通知。'), controls(page)]
  })
};
