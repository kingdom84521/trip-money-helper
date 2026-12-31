import { currentTrip } from '../../../../entities/trip/index.js';
import { noticeState, NoticeState, savePhone } from '../../../../entities/notice/index.js';
import { chooseMember, continueOpening } from '../../../../features/open-trip/index.js';
import { button, pageHeader } from '../../../../shared/ui/index.js';

/** isChanging 是從設定進來換人的，不是第一次選。 */
async function pick(page, name) {
  chooseMember(name);
  if (noticeState(currentTrip.id) === NoticeState.ON) savePhone(currentTrip.id).catch(() => {}); // 之後的通知要送給新的這個人
  if (page.params.isChanging) page.back();
  else await page.run(() => continueOpening(page));
}

export const memberPage = {
  name: 'member',
  render: page => ({
    header: pageHeader(page, '你是誰？', { onBack: () => (page.params.isChanging ? page.back() : page.reset('trips')) }),
    main: currentTrip.context.members.map(name => button(name, () => pick(page, name), { kind: 'choice', disabled: page.isBusy }))
  })
};
