import { showMoney } from '../ledger/terms.js';

/** 有人給錢的時候要送的通知。先記下來，存進試算表之後才送，沒有存成功就不會送。 */
export class Notices {
  #repayment = null;

  paid(repayment) {
    this.#repayment = repayment;
  }

  /** 回傳 sent 送了、none 還沒允許通知、failed 送失敗；沒有要送的就是 undefined。送不出去不影響記帳。 */
  async send({ ledger, people, phones }) {
    if (!this.#repayment) return undefined;
    const { from, to, amount, currency, method, done } = this.#repayment;
    this.#repayment = null;
    const { currencies } = ledger.options;
    const debt = ledger.debts().find(each => each.from === from && each.to === to);
    const left = debt
      ? `還要給你 ${currencies.map(each => showMoney(debt.amounts[each.name], each)).join('，或 ')}。`
      : '現在沒有欠你錢了。';
    const settled = done.length ? `，結清${done.join('、')}` : '';
    const money = showMoney(
      amount,
      currencies.find(({ name }) => name === currency)
    );
    const message = { title: `${from}給了你 ${money}`, body: `用${method}給的${settled}。${left}` };
    return (await phones.notify(people.tagOf(to), message)).status;
  }
}
