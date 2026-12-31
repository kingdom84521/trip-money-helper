import { currentTrip } from '../../../../entities/trip/index.js';
import { storageBoxes } from '../../../../features/connect-google/index.js';
import { continueOpening } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { pageHeader } from '../../../../shared/ui/index.js';

const goOn = page => page.run(() => continueOpening(page));

function keepOnPhone(page) {
  api.trips.query.setLocal(currentTrip.id, true);
  goOn(page);
}

/** 第一次進一起的團：私人的記帳要存在哪裡。 */
export const storagePage = {
  name: 'storage',
  onShow: () => api.account.prepare(),
  render: page => ({
    header: pageHeader(page, '你的私人記帳', { canGoBack: false }),
    main: [
      h('p', {}, '不用跟大家分的花費和代購要存在哪裡？'),
      storageBoxes(page, { onConnected: () => goOn(page), onPhoneOnly: () => keepOnPhone(page) })
    ]
  })
};
