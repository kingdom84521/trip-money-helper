import { toNumber } from '../../common/numbers.js';
import {
  canReopen,
  findOrder,
  lineAmount,
  lineKey,
  linesOfOrder,
  myShare,
  orderState,
  OrderState,
  paidPercent,
  paymentsOf,
  repaymentOf,
  shortfalls,
  sumOfLines
} from '../domain/debts.js';
import { balanceBetween, isPaidByEveryone, orderSlack } from '../domain/shared-order.js';

const OTHER_METHOD = '其他';
const newestFirst = (a, b) => (a.date === b.date ? b.row - a.row : a.date < b.date ? 1 : -1);

/** 一起的團的欠款、還沒認領完的消費，以及還錢。 */
export class DebtService {
  #contexts;
  #ledger;
  #preferences;
  #createId;

  constructor({ contexts, ledger, preferences, createId }) {
    this.#contexts = contexts;
    this.#ledger = ledger;
    this.#preferences = preferences;
    this.#createId = createId;
  }

  /** 用哪一個幣別看欠款。記帳和行程一律寫當初填的幣別，不受這個影響。 */
  viewCurrency(tripId) {
    const { money } = this.#contexts.of(tripId);
    return this.#preferences.seesInHomeCurrency('debts') && money.cashRate ? money.home : money.local;
  }

  summary(tripId) {
    const { state, me } = this.#contexts.of(tripId);
    return { iOwe: state.debts.filter(debt => debt.from === me), theyOwe: state.debts.filter(debt => debt.to === me) };
  }

  waitingOrders(tripId) {
    return this.#contexts
      .of(tripId)
      .orders.filter(order => order.open)
      .map(order => this.#describe(tripId, order));
  }

  closedOrders(tripId) {
    const context = this.#contexts.of(tripId);
    const all = context.state.spends || context.orders;
    return all
      .filter(order => !order.open)
      .sort(newestFirst)
      .map(order => this.#describe(tripId, order));
  }

  /** 找不到就是有人改過了，回傳 null。 */
  order(tripId, ref) {
    const context = this.#contexts.of(tripId);
    const order = findOrder({ orders: context.orders, expenses: context.sharedExpenses }, ref);
    return order ? this.#describe(tripId, order) : null;
  }

  claimPayment(tripId, order, { amount, currency, pay, date }) {
    const { me } = this.#contexts.of(tripId);
    return this.#ledger.claimPayment(tripId, order, { name: me, amount: toNumber(amount), currency, pay, date });
  }

  undoPayment(tripId, order, payment) {
    return this.#ledger.undoPayment(tripId, order, payment);
  }

  claimExtra(tripId, order, { amount, currency, more }) {
    const { me } = this.#contexts.of(tripId);
    return this.#ledger.claimExtra(tripId, order, { name: me, amount: toNumber(amount), currency, more });
  }

  undoExtra(tripId, order) {
    return this.#ledger.undoExtra(tripId, order, this.#contexts.of(tripId).me);
  }

  dropExtra(tripId, order) {
    return this.#ledger.dropExtra(tripId, order, this.#contexts.of(tripId).me);
  }

  /** 只能記自己給出去的錢，所以給錢的人一定是自己。 */
  draftRepayment(tripId, to, date) {
    const { state, me, members } = this.#contexts.of(tripId);
    const receiver = to || this.summary(tripId).iOwe[0]?.to || members.find(name => name !== me);
    return {
      id: this.#createId(),
      trip: tripId,
      amount: '',
      currency: this.viewCurrency(tripId),
      from: me,
      to: receiver,
      picks: [],
      method: state.methods[0],
      other: '',
      date
    };
  }

  /** 填還錢的時候要顯示的：可以結哪幾筆、總共欠多少、記完之後剩多少。 */
  previewRepayment(repayment) {
    const { money, me, state } = this.#contexts.of(repayment.trip);
    const target = { money, currency: repayment.currency };
    const lines = this.#payable(repayment);
    const picked = lines.filter(line => repayment.picks.includes(lineKey(line)));
    const lacks = shortfalls(picked, toNumber(repayment.amount), target);
    const due = balanceBetween(state.debts, me, repayment.to, repayment.currency);
    return {
      due,
      rest: due - toNumber(repayment.amount),
      slack: money.tolerance(repayment.currency),
      pickedTotal: sumOfLines(picked, target),
      lines: lines.map(line => ({
        ...line,
        key: lineKey(line),
        ...lineAmount(line, line.left, target),
        isPicked: picked.includes(line),
        lack: lacks[picked.indexOf(line)] || 0
      }))
    };
  }

  /** 換幣別的時候，剛好是選的那幾筆或全部還清，就用每一筆自己的匯率；不然用現在的匯率。 */
  convertRepayment(repayment, currency) {
    const { money, me, state } = this.#contexts.of(repayment.trip);
    const { due, slack, pickedTotal } = this.previewRepayment(repayment);
    const amount = toNumber(repayment.amount);
    if (!amount) return '';
    if (repayment.picks.length && Math.abs(pickedTotal - amount) <= slack)
      return money.format(this.previewRepayment({ ...repayment, currency }).pickedTotal, currency);
    if (due > slack && Math.abs(due - amount) <= slack)
      return money.format(balanceBetween(state.debts, me, repayment.to, currency), currency);
    return money.convertToText(amount, currency);
  }

  methods(tripId) {
    return [...this.#contexts.of(tripId).state.methods, OTHER_METHOD];
  }

  methodOf({ method, other }) {
    return method === OTHER_METHOD ? other.trim() : method;
  }

  saveRepayment(repayment) {
    const items = this.#payable(repayment)
      .filter(line => repayment.picks.includes(lineKey(line)))
      .map(({ row, item, date }) => ({ row, item, date }));
    const { id, trip, from, to, currency, date } = repayment;
    return this.#ledger.saveRepayment(trip, id, {
      from,
      to,
      amount: toNumber(repayment.amount),
      currency,
      method: this.methodOf(repayment),
      date,
      by: from,
      items
    });
  }

  undoRepayment(tripId, repayment) {
    return this.#ledger.undoRepayment(tripId, { ...repayment, by: this.#contexts.of(tripId).me });
  }

  #payable({ trip, from, to }) {
    return (this.#contexts.of(trip).state.owing || []).filter(line => line.from === from && line.to === to && line.left);
  }

  #describe(tripId, order) {
    const { me, money, members, state } = this.#contexts.of(tripId);
    const lines = linesOfOrder(state.owing || [], order).filter(line => line.from === me || line.to === me);
    const status = orderState(order, { lines, me, money });
    const view = { money, currency: this.viewCurrency(tripId) };
    const unsettled = lines.filter(line => line.left);
    return {
      ...order,
      status,
      isShort: order.open && order.left > orderSlack(order, money),
      isClaimable: isPaidByEveryone(order) && status === OrderState.UNPAID,
      isPaidByEveryone: isPaidByEveryone(order),
      percent: paidPercent(order),
      payments: paymentsOf(order, members),
      mine: myShare(order, { me, money }),
      canReopen: canReopen(order, { me, members }),
      canDropExtra: !order.by || order.by === me,
      iOwe: this.#totalOf(
        unsettled.filter(line => line.from === me),
        view
      ),
      waitingFor: new Set(unsettled.filter(line => line.to === me).map(line => line.from)).size,
      lines: lines.map(line => ({
        ...line,
        ...repaymentOf(line, state.repays || []),
        dueView: lineAmount(line, line.due, view),
        leftView: lineAmount(line, line.left, view),
        isPartlyPaid: line.left > 0 && line.left < line.due - money.tolerance(line.currency)
      }))
    };
  }

  #totalOf(lines, view) {
    return lines.length ? { amount: sumOfLines(lines, view), currency: lineAmount(lines[0], 0, view).currency } : null;
  }
}
