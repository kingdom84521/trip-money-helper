import { orderRow, waitingOrderBox } from '../../../../entities/order/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { currencyChoice } from '../../../../features/choose-currency/index.js';
import { api } from '../../../../shared/api/index.js';
import { dataChanged, h } from '../../../../shared/lib/index.js';
import { box, button, card, cardAmount, heading, line, note, tabs } from '../../../../shared/ui/index.js';
import { tripLayout } from '../../../../widgets/trip-layout/index.js';

const TABS = [
  { key: 'debts', label: '欠款' },
  { key: 'expenses', label: '消費' }
];

/** 每次打開都換成最新的數字。 */
async function reload(page) {
  try {
    await api.trips.query.refresh(currentTrip.id);
    dataChanged.send();
  } catch {
    if (page.isShown) page.fail('現在連不上，這是剛才的數字。');
  }
}

const openOrder = (page, { row, item, date, amount }) => page.open('order', { row, item, date, amount });

const debtCard = (page, { label, amount, action }) => {
  const choice = currencyChoice(page, 'debts');
  return card(h('p', {}, label), cardAmount(currentTrip.money, { amount, currency: choice.value }, choice), action);
};

function debtsView(page) {
  const { id, money } = currentTrip;
  const { iOwe, theyOwe } = api.debts.query.summary(id);
  const currency = currencyChoice(page, 'debts').value;
  const waiting = api.debts.query.waitingOrders(id);
  const total = theyOwe.reduce((sum, debt) => sum + debt.amounts[currency], 0);
  return [
    waiting.length > 0 && [
      heading('待認領'),
      waiting.map(order => waitingOrderBox(order, { money, onclick: () => openOrder(page, order) }))
    ],
    iOwe.map(debt =>
      debtCard(page, {
        label: `你還要給${debt.to}`,
        amount: debt.amounts[currency],
        action: button('給錢了', () => page.open('repayment', { to: debt.to }), { kind: 'white' })
      })
    ),
    !iOwe.length && theyOwe.length > 0 && debtCard(page, { label: '大家總共還要給你', amount: total }),
    !iOwe.length && !theyOwe.length && card(h('p', { class: 'state' }, '你沒有要給的，也沒有要收的')),
    theyOwe.length > 0 && [
      heading('還沒給你'),
      theyOwe.map(debt => box(line(`${debt.from}要給你`, { right: money.withUnit(debt.amounts[currency], currency) })))
    ]
  ];
}

function expensesView(page) {
  const { id, money } = currentTrip;
  const orders = api.debts.query.closedOrders(id);
  return orders.length
    ? orders.map(order => orderRow(order, { money, onclick: () => openOrder(page, order) }))
    : note('還沒有一起分的消費。');
}

/** 分帳：跟自己有關的欠款，以及大家的每一筆消費。 */
export const splitPage = {
  name: 'split',
  isLive: true,
  start: ({ tab = 'debts' }) => ({ tab }),
  onShow: reload,
  render: page => {
    const { header, bottom } = tripLayout(page);
    return {
      header,
      top: tabs(TABS, { value: page.state.tab, onPick: tab => page.set({ tab }) }),
      main: page.state.tab === 'debts' ? debtsView(page) : expensesView(page),
      isTight: true,
      bottom
    };
  }
};
