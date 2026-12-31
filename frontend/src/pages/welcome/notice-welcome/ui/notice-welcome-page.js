import { installSteps } from '../../../../features/install-app/index.js';
import { noticeState, NoticeState, turnOnNotice } from '../../../../entities/notice/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { h } from '../../../../shared/lib/index.js';
import { button, note, pageHeader } from '../../../../shared/ui/index.js';

const goHome = page => page.reset('itinerary');

/** 第一次進這一團，問要不要收錢通知。 */
export const noticeWelcomePage = {
  name: 'notice-welcome',
  render: page => {
    const state = noticeState(currentTrip.id);
    const header = pageHeader(page, '收錢通知', { canGoBack: false });
    if (state === NoticeState.INSTALL)
      return {
        header,
        main: [
          h('p', {}, 'iPhone 要先加到主畫面，才能收通知：'),
          installSteps(),
          button('繼續', () => goHome(page), { kind: 'solid' })
        ]
      };
    return {
      header,
      main: [
        h('p', {}, '有人給你錢的時候告訴你。'),
        state === NoticeState.ASK &&
          button(
            page.isBusy ? '設定中' : '允許通知',
            async () => (await page.run(() => turnOnNotice(currentTrip.id))) && goHome(page),
            {
              kind: 'solid',
              disabled: page.isBusy
            }
          ),
        state === NoticeState.BLOCKED && note('通知被關掉了，請到手機設定打開這個網站的通知。'),
        button('之後再說', () => goHome(page), { disabled: page.isBusy })
      ]
    };
  }
};
