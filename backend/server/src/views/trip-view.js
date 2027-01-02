/** 給手機的整份資料。 */
export async function describeTrip({ ledger, people, orders, owing, locks, places, pushKey }) {
  const expenses = ledger.expenses();
  const isWaiting = orders.waiting(expenses);
  return {
    title: ledger.title,
    names: ledger.members,
    people: people.shown,
    debts: ledger.debts(),
    orders: ledger.orders(expenses).map(order => ({
      left: Math.max(0, orders.left(order)),
      open: orders.isOpen(order),
      by: order.flag ? ledger.askerOf(order) : '',
      ...order
    })),
    // 「我的花費」用這個知道自己付了多少、分擔多少。open 是 true 代表還沒分攤
    spends: expenses.filter(({ date, share }) => date && share.length).map(expense => ({ ...expense, open: isWaiting(expense) })),
    owing: owing.lines(expenses),
    repays: ledger.repayments(),
    plan: ledger.plan().map(day => ({ ...day, steps: places.withPositions(day.steps) })),
    rides: ledger.rides(),
    locks: Object.fromEntries(
      Object.entries(locks.saved).map(([date, day]) => [date, { ...day, steps: places.withPositions(day.steps) }])
    ),
    places: places.describeWishes(ledger.wishes()),
    pushKey,
    ...ledger.options,
    ...(await ledger.rates())
  };
}
