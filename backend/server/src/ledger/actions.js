import { RequestError } from '../errors.js';
import { cleanExpense, cleanItems, cleanMoney, cleanRepayment, cleanText, cleanDate, pick } from './input.js';
import { EVERYONE, PAYS, tinyOf } from './terms.js';

const sumOf = list => list.reduce((sum, each) => sum + each, 0);

/**
 * 網站可以要求後端做的每一件事。這裡檢查送來的內容，再交給帳本。
 * 每一個的第一個參數是這次的 { book, people, orders, owing, asked, locks, notices }，後面是網站送來的。
 */
export const WRITES = {
  async webSaveExpense({ book, people, orders, asked }, sent) {
    const data = people.withCurrentNames(sent);
    const names = book.members.filter(Boolean);
    const clean = cleanExpense(data);
    if (!clean.item) throw new RequestError('請填買了什麼。');
    pick(clean.type, book.options.types);
    pick(clean.currency, book.currencyNames);
    pick(clean.pay, PAYS);
    if (clean.payer && !data.open) pick(clean.payer, names);
    (data.share || []).forEach(name => pick(name, names));
    const share = names.filter(name => (data.share || []).includes(name));
    if (!share.length) throw new RequestError('請選誰要一起分。');
    const more = await moreOf(book, { ...clean, share });
    const each = (clean.amount - sumOf(Object.values(more))) / share.length;
    if (each < 0) throw new RequestError('多出的錢加起來超過總金額了。');
    const expense = data.open ? await orders.open({ ...clean, share }, data) : { ...clean, share };
    const row = await book.addExpense(expense);
    if (expense.flag) asked.remember(expense, cleanText(data.by, 40));
    return { each, more, row, open: expense.payer === EVERYONE || expense.flag };
  },

  webUndoExpense({ book, people }, sent) {
    book.removeExpense(cleanExpense(people.withCurrentNames(sent)));
  },

  webClaimPayment({ book, people, orders }, ref, sent) {
    const data = people.withCurrentNames(sent);
    const order = orders.find(ref);
    const payment = {
      name: pick(cleanText(data.name, 40), book.members.filter(Boolean)),
      ...cleanMoney(data),
      pay: pick(cleanText(data.pay, 20), PAYS),
      date: cleanDate(data.date)
    };
    pick(payment.currency, book.currencyNames);
    const left = orders.left(order);
    const small = orders.tiny(order);
    if (order.payer !== EVERYONE || left <= small) throw new RequestError('這筆已經付完了。');
    if (orders.inOrder(order, payment) > left + small) throw new RequestError('超過還差的金額了，請重新整理看看還差多少。');
    book.addPayment(order, payment);
  },

  webUndoPayment({ book, people, orders }, ref, sent) {
    const data = people.withCurrentNames(sent);
    const order = orders.find(ref);
    const isSame = ({ name, date, currency, amount }) =>
      name === data.name && date === data.date && currency === data.currency && Math.abs(amount - data.amount) < 0.001;
    const payment = order.payments.find(each => each.row === data.row && isSame(each)) || order.payments.find(isSame);
    if (!payment) throw new RequestError('找不到這筆付款，可能已經有人改過了。');
    book.removePayment(order, payment);
  },

  webClaimExtra({ book, people, orders, asked }, ref, sent) {
    const data = people.withCurrentNames(sent);
    const order = orders.find(ref);
    if (!order.flag) throw new RequestError('這筆已經沒有人要多出了。');
    const name = cleanText(data.name, 40);
    if (!order.share.includes(name)) throw new RequestError('多出錢的人也要在一起分的名單裡。');
    const money = cleanMoney(data);
    pick(money.currency, book.currencyNames);
    const all = Object.values({ ...order.extra, [name]: money }).map(each => orders.inOrder(order, each));
    if (sumOf(all) > order.amount) throw new RequestError('多出的錢加起來超過總金額了。');
    const isMore = data.more === true; // 還有別人也要多出
    book.setExtra(order, name, money);
    book.setFlag(order, isMore);
    if (!isMore) asked.forget(order);
  },

  webUndoExtra({ book, people, orders }, ref, sentName) {
    const name = people.currentName(sentName);
    const order = orders.find(ref);
    if (!order.extra[name]) throw new RequestError('找不到這筆，可能已經有人改過了。');
    book.setExtra(order, name, null);
    book.setFlag(order, true);
  },

  webDropExtra({ book, people, orders, asked }, ref, sentBy) {
    const order = orders.find(ref);
    const by = asked.by(order);
    if (by && by !== people.currentName(sentBy)) throw new RequestError(`只有${by}可以改，這筆是他記的。`);
    book.setFlag(order, false);
    asked.forget(order);
  },

  webRemoveOrder({ book, people, orders, asked }, ref, sentBy) {
    const by = people.currentName(sentBy);
    const order = orders.find(ref);
    const claimed = [...order.payments.map(({ name }) => name), ...Object.keys(order.extra)];
    if (claimed.some(name => name !== by)) throw new RequestError('已經有別人認領了，不能刪掉。');
    book.removeOrder(order);
    asked.forget(order);
  },

  webSetStop({ book, people, orders }, ref, stop, sentBy) {
    const expense = orders.find(ref, book.expenses());
    if (!payersOf(book, expense).includes(people.currentName(sentBy))) throw new RequestError('只有付錢的人可以改。');
    book.setStop(expense, cleanText(stop, 80));
  },

  async webSaveRepayment({ book, people, owing, notices }, sent) {
    const data = people.withCurrentNames(sent);
    const names = book.members.filter(Boolean);
    const repayment = cleanRepayment(data);
    const { from, to, currency } = repayment;
    pick(from, names);
    pick(to, names);
    if (from === to) throw new RequestError('給錢和收錢的人不能是同一個人。');
    if (data.by !== from) throw new RequestError('只能記自己給的錢。');
    if (!repayment.method) throw new RequestError('請填怎麼給的。');
    pick(currency, book.currencyNames);
    const settled = await owing.settle(payOff(book, repayment), data.items || []);
    await book.addRepayment(settled);
    notices.paid(settled);
    return { amount: settled.amount, done: settled.done };
  },

  webUndoRepayment({ book, people }, sent) {
    const data = people.withCurrentNames(sent);
    const repayment = cleanRepayment(data);
    if (data.by !== repayment.from) throw new RequestError('只有給錢的人可以取消。');
    book.removeRepayment({ ...repayment, items: cleanItems(data.items) });
  },

  /** 自己加入這一團，或是認領名單上的名字。 */
  webJoin: ({ people }, data) => people.join(Object(data)),

  /** 改自己的名字，以前記過的也一起改。member 是只有自己的手機知道的 id。 */
  webRename: ({ people }, member, name) => people.rename(member, name),

  /** 鎖定那一天的行程。secret 是開團的時候只給開團的人的通行碼。 */
  webLockDay: ({ locks }, date, secret) => locks.lock(cleanDate(date), secret),

  webUnlockDay: ({ locks }, date, secret) => locks.unlock(cleanDate(date), secret)
};

/** 誰付的錢。當場結清的，每個人都算付錢的人。 */
function payersOf(book, { payer, payments, share }) {
  if (payer === EVERYONE) return payments.map(({ name }) => name);
  return book.members.includes(payer) ? [payer] : share;
}

/** 每個人多出的錢可以用不同的幣別，先都換成跟「金額」一樣的。 */
async function moreOf(book, { extra, share, currency, date, pay }) {
  if (Object.keys(extra).some(name => !share.includes(name))) throw new RequestError('多出錢的人也要在一起分的名單裡。');
  const entries = Object.entries(extra);
  entries.forEach(([, money]) => pick(money.currency, book.currencyNames));
  const isMixed = entries.some(([, money]) => money.currency !== currency);
  const rate = isMixed ? await book.rateFor({ date, currency, pay }) : 1;
  if (!rate) throw new RequestError('現在查不到匯率，多出的錢請先用跟金額一樣的幣別記。');
  const [local] = book.currencyNames;
  const inExpense = money => {
    if (money.currency === currency) return money.amount;
    return money.currency === local ? money.amount * rate : money.amount / rate;
  };
  return Object.fromEntries(entries.map(([name, money]) => [name, inExpense(money)]));
}

/** 剛好還清時，用欠款原本的數字，才不會剩下零頭。 */
function payOff(book, repayment) {
  const { from, to, amount, currency } = repayment;
  const debt = book.debts().find(each => each.from === from && each.to === to);
  const small = tinyOf(book.options.currencies.find(({ name }) => name === currency));
  if (!debt || Math.abs(debt.amounts[currency] - amount) > small) return repayment;
  return { ...repayment, amount: debt.amounts[currency], settles: debt };
}
