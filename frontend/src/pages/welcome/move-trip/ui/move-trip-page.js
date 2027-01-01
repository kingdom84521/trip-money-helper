import { currentTrip } from '../../../../entities/trip/index.js';
import { continueOpening } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, heading, muted, pageHeader } from '../../../../shared/ui/index.js';

async function move(page) {
  if (await page.run(() => api.moving.move(currentTrip.id))) continueOpening(page);
}

function putOff(page) {
  api.moving.putOff(currentTrip.id);
  continueOpening(page);
}

/** 以前用 Apps Script 的團，開團的人選一次試算表就換到新的後端。 */
export const moveTripPage = {
  name: 'move-trip',
  onShow: () => api.moving.prepare(),
  render: page => ({
    header: pageHeader(page, currentTrip.info.title, { canGoBack: false }),
    main: [
      box(
        heading('換到新的後端'),
        h('p', {}, '選一次這一團的試算表就好，之後不用再碰 Apps Script。'),
        button(page.isBusy ? '處理中' : '選試算表', () => move(page), { kind: 'go', disabled: page.isBusy })
      ),
      muted('朋友不用做任何事，原本的帳都會留著。'),
      button('之後再說', () => putOff(page), { disabled: page.isBusy })
    ]
  })
};
