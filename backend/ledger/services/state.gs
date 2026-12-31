// 網站要的整份資料。

function webState_() {
  const all = ledgerExpenses_(),
    open = openRows_(all);
  const orders = ledgerOrders_(all).map(o =>
    Object.assign({ left: Math.max(0, left_(o)), open: open[o.row], by: o.flag ? askedBy_(o) : '' }, o)
  );
  const waiting = o => isWaiting_(o, open);
  return Object.assign(
    {
      title: SpreadsheetApp.getActive().getName(),
      names: ledgerMembers_().filter(Boolean),
      people: publicPeople_(),
      debts: ledgerDebts_(),
      orders: orders,
      // 「我的花費」用這個知道自己付了多少、分擔多少。open 是 true 代表還沒分攤
      spends: all.filter(o => o.date && o.share.length).map(o => Object.assign({}, o, { open: waiting(o) })),
      owing: owing_(all, waiting),
      repays: ledgerRepayments_(),
      plan: ledgerPlan_(),
      pushKey: PropertiesService.getScriptProperties().getProperty(PUSH.PUBLIC) || ''
    },
    ledgerOptions_(),
    ledgerRates_()
  );
}
