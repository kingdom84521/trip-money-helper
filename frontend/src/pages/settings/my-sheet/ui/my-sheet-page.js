import { currentTrip } from '../../../../entities/trip/index.js';
import { connect, storageBoxes, syncText } from '../../../../features/connect-google/index.js';
import { api, SyncState } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, confirmButton, line, linkButton, muted, pageHeader } from '../../../../shared/ui/index.js';

function removeTrip(page) {
  api.trips.remove(currentTrip.id);
  currentTrip.select('');
  history.replaceState(history.state, '', currentTrip.address);
  page.reset('trips');
}

/** 只有沒有任何紀錄的團可以刪。 */
const removeButton = page =>
  api.trips.canRemove(currentTrip.id) &&
  confirmButton(page, { text: '刪掉這團', confirm: '確定刪掉', onConfirm: () => removeTrip(page) });

function syncedView(page) {
  const { info } = currentTrip;
  const { state, error } = api.sync.status(info);
  const url = api.sheetLinks.expenses(info);
  const text = state === SyncState.RECONNECT ? '重新連接' : '現在同步';
  return [
    box(line(syncText(info), { sub: api.account.email })),
    error && h('p', { class: 'muted copyable' }, error),
    url && linkButton('打開我的試算表', url),
    button(page.isBusy ? '同步中' : text, () => connect(page), { disabled: page.isBusy }),
    muted('我的花費和代購只有你看得到。')
  ];
}

export const mySheetPage = {
  name: 'my-sheet',
  isLive: true,
  onShow: () => api.account.prepare(),
  render: page => {
    const isPhoneOnly = api.sync.status(currentTrip.info).state === SyncState.PHONE_ONLY;
    return {
      header: pageHeader(page, '我的試算表'),
      main: [isPhoneOnly ? storageBoxes(page, {}) : syncedView(page), removeButton(page)]
    };
  }
};
