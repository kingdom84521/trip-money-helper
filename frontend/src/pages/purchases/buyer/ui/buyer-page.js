import { nameWithQuantity, thumbnail, wishNote } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { currencyChoice, inChosenCurrency } from '../../../../features/choose-currency/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { AccountState, api, isPending, toNumber } from '../../../../shared/api/index.js';
import { h, shareText } from '../../../../shared/lib/index.js';
import {
  box,
  button,
  card,
  cardAmount,
  deeperRow,
  heading,
  line,
  note,
  pageHeader,
  row,
  showToast
} from '../../../../shared/ui/index.js';

const FULL_PERCENT = 100;

const TITLES = {
  [AccountState.OWES]: who => `要跟${who}收`,
  [AccountState.NOTHING]: who => `要跟${who}收`,
  [AccountState.REFUND]: who => `要退${who}`,
  [AccountState.SETTLED]: who => `已經跟${who}收了`
};

function settleButton(page, { who, state }) {
  const { id } = currentTrip;
  const settle = () => {
    api.purchases.settleAccount(id, who);
    renewInBackground();
    page.redraw();
  };
  const reopen = () => {
    api.purchases.query.reopenAccount(id, who);
    page.redraw();
  };
  if (state === AccountState.SETTLED) return button('還沒收到', reopen, { kind: 'outline' });
  if (state === AccountState.OWES) return button('收到錢了', settle, { kind: 'white' });
  return state === AccountState.REFUND && button('退錢了', settle, { kind: 'white' });
}

async function sendStatement(page, who) {
  const text = api.purchases.query.statement(currentTrip.id, who);
  const result = await shareText(text);
  if (result === 'copied') showToast('已經複製明細。');
  if (result === 'failed') page.set({ statement: text }); // 沒有辦法複製，就顯示出來自己選
}

function goodsRow(page, purchase, show) {
  const state = purchase.none ? '都沒有賣' : isPending(purchase) && '還沒買';
  return row(nameWithQuantity(purchase), {
    sub: [state, wishNote(purchase)].filter(Boolean).join('，'),
    before: thumbnail(purchase),
    right: show(api.purchases.query.cost(purchase)),
    onclick: () => page.open('purchase', { id: purchase.id }),
    look: 'plain'
  });
}

function shippingRow(page, { fee, part, cost }, { money, show }) {
  const whole = money.withUnit(toNumber(fee.amount), fee.currency);
  return row(fee.name, {
    sub: part === 1 ? '' : `${whole}的 ${Math.round(part * FULL_PERCENT)}%`,
    right: show(cost),
    onclick: () => page.open('shipping-edit', { id: fee.id }),
    look: 'plain'
  });
}

/** 跟一個人收多少：東西、運費和代購費。 */
export const buyerPage = {
  name: 'buyer',
  isLive: true,
  render: page => {
    const { who } = page.params;
    const { id, money } = currentTrip;
    const account = api.purchases.query.account(id, who);
    if (!account) return { header: pageHeader(page, who), main: note(`已經沒有要跟${who}收的錢了。`) };
    const choice = currencyChoice(page, 'purchases');
    const shown = amount => inChosenCurrency(amount, choice.value);
    const show = amount => money.withUnit(shown(amount).amount, choice.value);
    const { state, own, shipping, total, left, got } = account;
    const isSettled = state === AccountState.SETTLED;
    return {
      header: pageHeader(page, who),
      top: card(
        h('p', {}, TITLES[state](who)),
        cardAmount(money, shown(isSettled ? total : Math.abs(left)), choice),
        settleButton(page, account)
      ),
      main: [
        own.length > 0 &&
          box(
            heading('東西'),
            own.map(purchase => goodsRow(page, purchase, show))
          ),
        shipping.length > 0 &&
          box(
            heading('運費'),
            shipping.map(share => shippingRow(page, share, { money, show }))
          ),
        own.length > 0 &&
          deeperRow('代購費', `${account.ruleText}${account.charge ? `，${show(account.charge)}` : ''}`, () =>
            page.open('fee-rule', { who })
          ),
        !isSettled && got.length > 0 && box(line('已經收到', { right: show(total - left) })),
        button(`傳明細給${who}`, () => sendStatement(page, who)),
        page.state.statement && h('pre', {}, page.state.statement)
      ]
    };
  }
};
