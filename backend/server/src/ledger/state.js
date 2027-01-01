/** 網站要的整份資料。 */
export async function describeState({ book, people, orders, owing, asked, locks, places, pushKey }) {
  const expenses = book.expenses();
  const isWaiting = orders.waiting(expenses);
  return {
    title: book.title,
    names: book.members.filter(Boolean),
    people: people.shown,
    debts: book.debts(),
    orders: book.orders(expenses).map(order => ({
      left: Math.max(0, orders.left(order)),
      open: orders.isOpen(order),
      by: order.flag ? asked.by(order) : '',
      ...order
    })),
    // 「我的花費」用這個知道自己付了多少、分擔多少。open 是 true 代表還沒分攤
    spends: expenses.filter(({ date, share }) => date && share.length).map(expense => ({ ...expense, open: isWaiting(expense) })),
    owing: owing.lines(expenses),
    repays: book.repayments(),
    plan: book.plan().map(day => ({ ...day, steps: places.withPositions(day.steps) })),
    rides: book.rides(),
    locks: Object.fromEntries(
      Object.entries(locks.saved).map(([date, day]) => [date, { ...day, steps: places.withPositions(day.steps) }])
    ),
    places: places.describeWishes(book.wishes()),
    pushKey,
    ...book.options,
    ...(await book.rates())
  };
}
