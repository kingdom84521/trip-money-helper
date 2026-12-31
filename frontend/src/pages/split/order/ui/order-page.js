import { progressBar } from '../../../../entities/order/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { currencyChoice } from '../../../../features/choose-currency/index.js';
import { api, OrderState, shortDate } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import {
  actions,
  bigNumber,
  box,
  button,
  card,
  currencySwitch,
  heading,
  line,
  muted,
  note,
  pageHeader,
  tag
} from '../../../../shared/ui/index.js';
import { changeOrder, extraBox, paymentBox } from './claim-boxes.js';

const refOf = ({ row, item, date, amount }) => ({ row, item, date, amount });

function stateText(order, money) {
  const show = ({ amount, currency }) => money.withUnit(amount, currency);
  switch (order.status) {
    case OrderState.UNPAID:
      return `還差 ${money.withUnit(order.left, order.currency)}`;
    case OrderState.PAID:
      return order.flag ? '已付完，多出待認領' : '已付完';
    case OrderState.I_OWE:
      return `你要給 ${show(order.iOwe)}`;
    case OrderState.THEY_OWE:
      return `還有 ${order.waitingFor} 個人沒給你`;
    case OrderState.SETTLED:
      return '已結清';
    default:
      return '你沒有要給的，也沒有要收的';
  }
}

function orderCard(page, order) {
  const { money } = currentTrip;
  const choice = { ...currencyChoice(page, 'debts'), label: '用哪一個幣別看' };
  return card(
    h('b', {}, order.item),
    bigNumber(money.format(order.amount, order.currency), money.unitOf(order.currency)),
    h('p', { class: 'soft' }, [shortDate(order.date), order.type].filter(Boolean).join('，')),
    order.open && progressBar(order.percent),
    h(
      'div',
      { class: 'sum' },
      h('p', { class: 'state' }, stateText(order, money)),
      order.status === OrderState.I_OWE && currencySwitch(money.names, choice)
    )
  );
}

const editButton = (page, onclick) => button('修改', onclick, { disabled: page.isBusy });

function paymentsBox(page, order) {
  const { id, info, money } = currentTrip;
  const undo = payment => () => changeOrder(page, () => api.debts.query.undoPayment(id, refOf(order), payment));
  return box(
    heading('已付'),
    order.payments.map(payment =>
      line(payment.name, {
        sub: `${shortDate(payment.date)} ${payment.pay}`,
        right: money.withUnit(payment.amount, payment.currency),
        action: order.isPaidByEveryone && payment.name === info.me && editButton(page, undo(payment))
      })
    )
  );
}

/** 還在認領的要看得到大家，才知道還差誰。分好之後就只看跟自己有關的。 */
function shareBox(page, order) {
  const { id, info, money } = currentTrip;
  const extraText = ({ amount, currency }) => `多出 ${money.withUnit(amount, currency)}`;
  if (order.open) {
    const extras = Object.entries(order.extra);
    const undo = () => changeOrder(page, () => api.debts.query.undoExtra(id, refOf(order)));
    return (
      extras.length > 0 &&
      box(
        heading('多出'),
        extras.map(([name, extra]) => line(name, { sub: extraText(extra), action: name === info.me && editButton(page, undo) }))
      )
    );
  }
  return (
    order.mine &&
    box(
      line('你分擔的', {
        sub: order.mine.extra && extraText(order.mine.extra),
        right: money.withUnit(order.mine.amount, order.currency)
      })
    )
  );
}

/** 怎麼結清的，例如「2/23 現金，跟計程車一起給」。 */
function howSettled({ repayment, together }) {
  if (!repayment) return '';
  return `${shortDate(repayment.date)} ${repayment.method}${together.length ? `，跟${together.join('、')}一起給` : ''}`;
}

/** 一個人在這筆消費還欠多少。用哪一次還錢結清的，自己可以取消。 */
function owedLine(page, owed) {
  const { id, info, money } = currentTrip;
  const show = ({ amount, currency }) => money.withUnit(amount, currency);
  const nameOf = name => (name === info.me ? '你' : name);
  const canUndo = owed.repayment?.date && owed.from === info.me;
  const undo = () => page.run(() => api.debts.query.undoRepayment(id, owed.repayment));
  return line(`${nameOf(owed.from)}${owed.left ? '要給' : '給'}${nameOf(owed.to)}`, {
    sub: [owed.isPartlyPaid && `原本 ${show(owed.dueView)}`, howSettled(owed)].filter(Boolean).join('，'),
    right: owed.left > 0 && show(owed.leftView),
    action: [!owed.left && tag('已結清'), canUndo && button('記錯了', undo, { disabled: page.isBusy })]
  });
}

/** 還沒有別人認領的時候，可以整筆拿回來改。 */
async function reopen(page, order) {
  let record = null;
  const isDone = await page.run(async () => {
    record = await api.expenses.reopenOrder(currentTrip.id, order);
  });
  if (isDone) page.replace('record', { id: record.id });
}

/** 大家一起分的一筆消費。還沒分好的叫訂單，每個人用自己的手機認領。 */
export const orderPage = {
  name: 'order',
  render: page => {
    const order = api.debts.query.order(currentTrip.id, page.params);
    if (!order) return { header: pageHeader(page, '這筆訂單'), main: note('找不到這筆，可能已經有人改過了。') };
    const debt = order.lines.find(owed => owed.from === currentTrip.info.me && owed.left);
    return {
      header: pageHeader(page, order.open ? '這筆訂單' : '這筆消費'),
      top: orderCard(page, order),
      main: [
        order.payments.length > 0 && paymentsBox(page, order),
        order.isClaimable && paymentBox(page, order),
        order.flag && extraBox(page, order),
        shareBox(page, order),
        order.lines.length > 0 && box(order.lines.map(owed => owedLine(page, owed))),
        order.stop && muted(`在${order.stop}花的`),
        order.canReopen && button('改這筆', () => reopen(page, order), { kind: 'link', disabled: page.isBusy })
      ],
      footer:
        debt &&
        actions(
          button('給錢了', () => page.open('repayment', { to: debt.to, item: order.item, date: order.date }), { kind: 'go' })
        )
    };
  }
};
