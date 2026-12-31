import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { APP_NAME } from '../../../../shared/config/index.js';
import { button, muted, pageHeader } from '../../../../shared/ui/index.js';

/** params：id 是還沒讀過資料的團；link 是別人分享的網址，要先加入。 */
async function load(page) {
  const { id, link, landing, slot } = page.params;
  let trip = { id };
  const isDone = await page.run(async () => {
    if (link) trip = await api.trips.join(link);
    else await api.trips.query.refresh(id);
  });
  if (isDone) openTrip(page, trip.id, { landing, slot: slot ?? api.trips.query.parseLink(link || '')?.slot });
}

/** 第一次打開這一團，手機裡還沒有資料。 */
export const loadingPage = {
  name: 'loading',
  onShow: load,
  render: page => ({
    header: pageHeader(page, APP_NAME, { canGoBack: false }),
    main: page.error
      ? [button('再試一次', () => load(page)), button('我的團', () => page.reset('trips'), { kind: 'link' })]
      : muted('讀取中')
  })
};
