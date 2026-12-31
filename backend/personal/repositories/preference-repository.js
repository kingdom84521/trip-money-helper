/** 這支手機的小設定：看過說明了沒、收錢的時候用哪一種幣別看。 */
export class PreferenceRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  get isIntroduced() {
    return this.#database.readText('hello') === '1';
  }

  markIntroduced() {
    this.#database.writeText('hello', '1');
  }

  /** where 是 'debts' 或 'purchases'，各記各的，互不影響。 */
  seesInHomeCurrency(where) {
    return this.#database.readText(this.#viewKey(where)) === 'home';
  }

  setSeesInHomeCurrency(where, value) {
    this.#database.writeText(this.#viewKey(where), value ? 'home' : '');
  }

  #viewKey(where) {
    return where === 'purchases' ? 'see_buy' : 'see';
  }
}
