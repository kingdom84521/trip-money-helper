import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { baseUrl } from '../../../../shared/config/index.js';
import { actions, button, note, pageHeader, selectField, textField } from '../../../../shared/ui/index.js';

const YEN = '日圓（JPY）';
const CURRENCY = /^(.+)（([A-Z]{3})）$/;
let currencies = [YEN];

/** 可以選的幣別跟試算表範本用同一份。讀不到就只有日圓可以選。 */
async function loadCurrencies(page) {
  if (currencies.length > 1) return;
  try {
    const template = await (await fetch(`${baseUrl}templates/new-trip.json`)).json();
    currencies = template.lists['幣別'];
    page.redraw();
  } catch {
    /* 沒有網路的時候也連不到 Google，之後再開 */
  }
}

async function create(page) {
  const [, name, code] = CURRENCY.exec(page.state.currency);
  let trip = null;
  const isDone = await page.run(async () => {
    trip = await api.trips.create({ title: page.state.title, currency: { name, code } });
  });
  if (isDone) openTrip(page, trip.id);
}

export const newTripPage = {
  name: 'new-trip',
  start: () => ({ title: '', currency: YEN }),
  onShow: page => {
    api.account.prepare();
    loadCurrencies(page);
  },
  render: page => ({
    header: pageHeader(page, '開新的團'),
    main: [
      api.seats.isCrowded && note('現在使用的人很多。人數到上限的時候，你的朋友可能不能加入你的團。'),
      textField('名稱', {
        id: 'title',
        value: page.state.title,
        maxlength: '30',
        placeholder: '例如：檳城',
        onType: title => page.type({ title })
      }),
      selectField('當地的錢', {
        id: 'currency',
        value: page.state.currency,
        options: currencies.map(key => ({ key, label: key })),
        onPick: currency => page.type({ currency })
      })
    ],
    footer: actions(
      button(page.isBusy ? '建立試算表中' : api.account.isConnected ? '開團' : '連接 Google 試算表並開團', () => create(page), {
        kind: 'go',
        disabled: page.isBusy
      })
    )
  })
};
