const keyOf = ({ date, item, amount }) => [date, item, amount].join('|');

/** 誰記了「有人要多出」的消費，只有他可以改成沒有人要多出。 */
export class Asked {
  #book;
  #people;
  #list;

  /** list 是上次存下來的 { 哪一筆: 名字 }。 */
  constructor({ book, people, list = {} }) {
    this.#book = book;
    this.#people = people;
    this.#list = { ...list };
  }

  get saved() {
    return this.#list;
  }

  by(order) {
    const { members } = this.#book;
    const name = this.#people.currentName(this.#list[keyOf(order)]);
    if (members.includes(name)) return name;
    return members.includes(order.payer) ? order.payer : '';
  }

  remember(expense, name) {
    this.#list[keyOf(expense)] = name;
  }

  forget(order) {
    delete this.#list[keyOf(order)];
  }

  /** 項目改了名稱，還是同一筆。 */
  renameItems(renames) {
    renames.forEach(({ date, amount, old, now }) => {
      const [from, to] = [old, now].map(item => keyOf({ date, item, amount }));
      if (!(from in this.#list)) return;
      this.#list[to] = this.#list[from];
      delete this.#list[from];
    });
  }
}
