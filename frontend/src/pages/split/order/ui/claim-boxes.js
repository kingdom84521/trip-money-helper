import { api, PAY_METHODS, toNumber } from '../../../../shared/api/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { h } from '../../../../shared/lib/index.js';
import { amountField, box, button, checkbox, chips, heading, highlightBox, tag } from '../../../../shared/ui/index.js';

/** 哪一筆消費。試算表的列可能會移動，所以內容也要一起給。 */
export const refOf = ({ row, item, date, amount }) => ({ row, item, date, amount });

/** 改了這筆訂單之後，填到一半的都清掉。 */
export async function changeOrder(page, work) {
  if (await page.run(work)) page.set({ claim: null, extra: null });
}

/** 還沒付清：我付了多少。先放還差的金額。 */
export function paymentBox(page, order) {
  const { money, id } = currentTrip;
  const claim = page.state.claim || {
    amount: money.format(order.left, order.currency),
    currency: order.currency,
    pay: PAY_METHODS[0]
  };
  const change = patch => ({ claim: { ...(page.state.claim || claim), ...patch } });
  const convert = currency => {
    const { amount, currency: from } = page.state.claim || claim;
    return order.rate ? money.format(money.convertAt(toNumber(amount), from, currency, order.rate), currency) : amount;
  };
  return highlightBox(
    heading('我付了'),
    amountField({
      label: '我付了多少',
      value: claim.amount,
      money,
      currency: claim.currency,
      onType: amount => page.type(change({ amount })),
      onCurrency: currency => page.set(change({ currency, amount: convert(currency) }))
    }),
    chips(PAY_METHODS, { value: claim.pay, columns: PAY_METHODS.length, onPick: pay => page.set(change({ pay })) }),
    button(
      page.isBusy ? '儲存中' : '記下來',
      () => changeOrder(page, () => api.debts.claimPayment(id, refOf(order), page.state.claim || claim)),
      { kind: 'go', disabled: page.isBusy }
    )
  );
}

function extraForm(page, order) {
  const { money, id } = currentTrip;
  const { extra } = page.state;
  const change = patch => ({ extra: { ...page.state.extra, ...patch } });
  return highlightBox(
    heading('我多出'),
    amountField({
      label: '我多出多少',
      value: extra.amount,
      money,
      currency: extra.currency,
      onType: amount => page.type(change({ amount })),
      onCurrency: currency => page.set(change({ currency }))
    }),
    checkbox('還有別人要多出', { checked: extra.more, onChange: more => page.set(change({ more })) }),
    button(
      page.isBusy ? '儲存中' : '記下來',
      () => changeOrder(page, () => api.debts.claimExtra(id, refOf(order), page.state.extra)),
      { kind: 'go', disabled: page.isBusy }
    )
  );
}

/** 有人要多出，但是還不知道是誰、多出多少。 */
export function extraBox(page, order) {
  if (page.state.extra) return extraForm(page, order);
  const { id, info } = currentTrip;
  return box(
    h('div', { class: 'line' }, heading('多出'), tag('待認領', { isHot: true })),
    order.share.includes(info.me) &&
      button('我要多出', () => page.set({ extra: { amount: '', currency: order.currency, more: false } }), {
        disabled: page.isBusy
      }),
    order.canDropExtra &&
      button('沒有人要多出', () => changeOrder(page, () => api.debts.dropExtra(id, refOf(order))), {
        kind: 'link',
        disabled: page.isBusy
      })
  );
}
