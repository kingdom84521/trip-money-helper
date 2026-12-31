import { expectedAmount } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { activeWishIndex, api, longDate, MAX_WISHES, wishLabel } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, button, card, confirmButton, pageHeader, selectField, textField } from '../../../../shared/ui/index.js';
import { goodsFields, wishBox } from './goods-fields.js';

const UNDECIDED = { key: '', label: '還沒決定' };

/** params：id 是修改哪一樣，不然就是加一樣，who、date、stop 是先填好的。 */
function start({ id, ...known }) {
  const { purchases } = api;
  const purchase = id ? purchases.find(id) : purchases.draft(currentTrip.id, known);
  return { purchase: purchases.editing.settle(purchase) };
}

/** 哪一天、在哪一站買。換一天之後，那一站要重選。 */
function whereFields(page) {
  const { id } = currentTrip;
  const { purchase } = page.state;
  const change = patch => page.set({ purchase: { ...page.state.purchase, ...patch } });
  const days = [...new Set([...api.itinerary.days(id), purchase.date].filter(Boolean))].sort();
  const steps = purchase.date ? api.itinerary.steps(id, purchase.date) : [];
  const stops = steps.map(step => ({ key: step.key, label: [step.time, step.key].filter(Boolean).join(' ') }));
  const isGone = purchase.stop && !steps.some(step => step.key === purchase.stop); // 行程改過，原本選的那一站不見了
  return [
    selectField('哪一天買', {
      id: 'date',
      value: purchase.date || '',
      options: [UNDECIDED, ...days.map(key => ({ key, label: longDate(key) }))],
      onPick: date => change({ date, stop: '' })
    }),
    selectField('在哪裡買', {
      id: 'stop',
      value: purchase.stop || '',
      options: [UNDECIDED, ...(isGone ? [{ key: purchase.stop, label: purchase.stop }] : []), ...stops],
      disabled: !stops.length && !isGone,
      onPick: stop => change({ stop })
    })
  ];
}

async function save(page) {
  renewInBackground();
  if (await page.run(() => api.purchases.save(page.state.purchase))) page.back();
}

/** 刪掉之後，看那一樣的頁面也不用再看。 */
function remove(page) {
  api.purchases.remove(page.params.id);
  page.back({ skip: 'purchase' });
}

function wishFields(page, money) {
  const { purchase } = page.state;
  if (!purchase.wishes) return goodsFields(page, { wish: purchase, index: 0, money });
  const active = activeWishIndex(purchase);
  return purchase.wishes.map((wish, index) => wishBox(page, { wish, index, money, isActive: index === active }));
}

export const purchaseEditPage = {
  name: 'purchase-edit',
  start,
  render: page => {
    const { id, money } = currentTrip;
    const { purchase } = page.state;
    const { purchases } = api;
    const isEditing = Boolean(page.params.id);
    const count = purchase.wishes?.length || 1;
    const buyers = [...new Set(purchases.items(id).map(item => item.who))];
    const addText = purchase.wishes ? `加${wishLabel(count)}` : '加第二志願，買不到就改買';
    return {
      header: pageHeader(page, isEditing ? '修改代購' : '加一樣代購'),
      top: page.live(() => card(expectedAmount(page.state.purchase, money))),
      main: [
        textField('誰要的', {
          id: 'who',
          value: purchase.who,
          maxlength: '20',
          list: 'buyers',
          onType: who => page.type({ purchase: { ...page.state.purchase, who } })
        }),
        h(
          'datalist',
          { id: 'buyers' },
          buyers.map(value => h('option', { value }))
        ),
        wishFields(page, money),
        count < MAX_WISHES &&
          button(addText, () => page.set({ purchase: purchases.editing.addWish(page.state.purchase) }), {
            disabled: page.isBusy
          }),
        whereFields(page),
        isEditing && confirmButton(page, { text: '刪掉', confirm: '確定刪掉', onConfirm: () => remove(page) })
      ],
      footer: actions(button('記下來', () => save(page), { kind: 'go', disabled: page.isBusy }))
    };
  }
};
