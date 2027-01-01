import { installSteps } from '../../../../features/install-app/index.js';
import { h } from '../../../../shared/lib/index.js';
import { button, pageHeader } from '../../../../shared/ui/index.js';

/** 第一次進一起的團，iPhone 還沒安裝的話要說明一次，不然收不到通知。 */
export const noticeWelcomePage = {
  name: 'notice-welcome',
  render: page => ({
    header: pageHeader(page, '收錢通知', { canGoBack: false }),
    main: [
      h('p', {}, 'iPhone 要先加到主畫面，才能收通知：'),
      installSteps(),
      button('繼續', () => page.reset('itinerary'), { kind: 'solid' })
    ]
  })
};
