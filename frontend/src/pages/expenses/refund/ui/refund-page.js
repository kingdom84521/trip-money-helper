import { currentTrip } from '../../../../entities/trip/index.js';
import { api, RefundState, shortDate, TAX_CURRENCY } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { bigNumber, box, button, card, note, numberInput, pageHeader, tag } from '../../../../shared/ui/index.js';

const yen = amount => `${amount.toLocaleString('en-US')} ${TAX_CURRENCY}`;
const CALM_STATES = [RefundState.CONFIRMED, RefundState.RECEIVED];

function amountText({ shortfall, state, refund }) {
  if (shortfall > 0) return `未稅還差 ${yen(Math.ceil(shortfall))}`;
  return `${state === RefundState.RECEIVED ? '收到' : '退'} ${yen(refund)}`;
}

const done = (page, work) => () => {
  work();
  page.redraw();
};

function receiveForm(page, shop) {
  const save = async () => {
    const isDone = await page.run(() => api.refunds.receive(currentTrip.id, shop.key, page.state.amount));
    if (isDone) page.set({ receiving: '' });
  };
  return [
    h(
      'div',
      { class: 'amount-field' },
      numberInput({ class: 'text', 'aria-label': '收到多少', value: page.state.amount, onType: amount => page.type({ amount }) }),
      TAX_CURRENCY
    ),
    button(page.isBusy ? '儲存中' : '記下來', save, { kind: 'go', disabled: page.isBusy })
  ];
}

function nextAction(page, shop) {
  const { id } = currentTrip;
  const { query } = api.refunds;
  if (shop.state === RefundState.RECEIVED)
    return button('還沒收到', () => page.run(() => query.undoReceive(id, shop.key)), { kind: 'link', disabled: page.isBusy });
  if (shop.state !== RefundState.CONFIRMED) return null;
  if (page.state.receiving === shop.key) return receiveForm(page, shop);
  return h(
    'div',
    { class: 'pair' },
    button('收到退稅', () => page.set({ receiving: shop.key, amount: shop.refund.toLocaleString('en-US') })),
    button(
      '還沒確認',
      done(page, () => query.unconfirm(id, shop.key)),
      { kind: 'link' }
    )
  );
}

const shopBox = (page, shop) =>
  box(
    h('div', { class: 'line' }, h('b', {}, shop.store), tag(shop.state, { isHot: !CALM_STATES.includes(shop.state) })),
    h(
      'div',
      { class: 'line' },
      h('span', { class: 'muted' }, `${shortDate(shop.date)}，買了 ${yen(shop.paid)}`),
      h('b', {}, amountText(shop))
    ),
    nextAction(page, shop)
  );

/** 退稅的進度，同一家店同一天算在一起。 */
export const refundPage = {
  name: 'refund',
  start: () => ({ receiving: '', amount: '' }),
  render: page => {
    const { id } = currentTrip;
    const { query } = api.refunds;
    const shops = query.shops(id);
    const isWaiting = shops.some(shop => shop.state === RefundState.AWAITING_CUSTOMS);
    return {
      header: pageHeader(page, '退稅'),
      top: card(
        h('p', { class: 'soft' }, '預計退稅'),
        bigNumber(query.expectedTotal(id).toLocaleString('en-US'), TAX_CURRENCY),
        isWaiting &&
          button(
            '海關確認了',
            done(page, () => query.confirmAll(id)),
            { kind: 'white' }
          )
      ),
      main: shops.length ? shops.map(shop => shopBox(page, shop)) : note('填了店名和金額，這裡會算可以退多少。')
    };
  }
};
