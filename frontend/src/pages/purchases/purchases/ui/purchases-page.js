import { holdHint, nameWithQuantity, purchaseAmount, thumbnail, wishNote } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { currencyChoice, inChosenCurrency } from '../../../../features/choose-currency/index.js';
import { otherWishRows, purchasePress } from '../../../../features/choose-wish/index.js';
import { AccountState, api, isPending, shortDate, toNumber } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { button, card, cardAmount, deeperRow, headingWith, note, row, tabs, tag } from '../../../../shared/ui/index.js';
import { tripLayout } from '../../../../widgets/trip-layout/index.js';

const TABS = [
  { key: 'shopping', label: '要買的' },
  { key: 'money', label: '收錢' }
];

const placeText = ({ date, stop }) => [date && shortDate(date), stop].filter(Boolean).join(' ');

const shoppingRow = (page, purchase, money) => [
  row(nameWithQuantity(purchase), {
    sub: [purchase.who, placeText(purchase), wishNote(purchase)].filter(Boolean).join('，'),
    before: thumbnail(purchase),
    right: toNumber(purchase.amount) ? purchaseAmount(purchase, money) : '還沒填金額',
    press: purchasePress(page, purchase)
  }),
  otherWishRows(page, purchase, money)
];

function shoppingView(page) {
  const { id, money } = currentTrip;
  const items = api.purchases.items(id);
  const pending = items.filter(isPending);
  const finished = items.length - pending.length;
  return [
    headingWith(
      `還沒買${holdHint(pending)}`,
      button('加一樣', () => page.open('purchase-edit', {}))
    ),
    !pending.length && note(items.length ? '都買好了。' : '還沒有要幫別人買的東西。'),
    pending.map(purchase => shoppingRow(page, purchase, money)),
    finished > 0 && deeperRow('買了', `${finished} 樣`, () => page.open('bought'))
  ];
}

function describeAccount({ own, pending, shipping }) {
  if (!own.length) return shipping.length ? '只有運費' : '東西都刪掉了';
  const rest = pending === own.length ? '還沒買' : `${pending} 樣還沒買`;
  return `${own.length} 樣，${pending ? rest : own.every(item => item.none) ? '都沒有賣' : '都買了'}`;
}

function accountRow(page, account, show) {
  const { state, left, who } = account;
  const isSettled = state === AccountState.SETTLED;
  return row(who, {
    sub: describeAccount(account),
    tags: [isSettled && tag('收到了'), state === AccountState.REFUND && tag('要退錢', { isHot: true })],
    right: !isSettled && show(Math.abs(left)),
    onclick: () => page.open('buyer', { who })
  });
}

function moneyView(page) {
  const { id, money } = currentTrip;
  const totals = api.buyers.totals(id);
  const choice = currencyChoice(page, 'purchases');
  const show = amount => {
    const shown = inChosenCurrency(amount, choice.value);
    return money.withUnit(shown.amount, shown.currency);
  };
  return [
    card(
      h('p', {}, '要跟大家收'),
      cardAmount(money, inChosenCurrency(totals.left, choice.value), choice),
      h('p', { class: 'soft' }, `商品 ${show(totals.goods)}，運費 ${show(totals.shipping)}，代購費 ${show(totals.charge)}`)
    ),
    !totals.accounts.length && note('加了代購之後，這裡會算要跟每個人收多少。'),
    totals.accounts.map(account => accountRow(page, account, show)),
    deeperRow('運費', show(totals.shipping), () => page.open('shipping'))
  ];
}

/** 代購：要買的東西，以及要跟大家收的錢。 */
export const purchasesPage = {
  name: 'purchases',
  isLive: true,
  start: ({ tab = 'shopping' }) => ({ tab }),
  render: page => {
    const { header, bottom } = tripLayout(page);
    return {
      header,
      top: tabs(TABS, { value: page.state.tab, onPick: tab => page.set({ tab }) }),
      isTight: true,
      main: page.state.tab === 'shopping' ? shoppingView(page) : moneyView(page),
      bottom
    };
  }
};
