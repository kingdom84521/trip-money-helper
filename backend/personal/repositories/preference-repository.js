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

  /** 這一團的通知是用哪一把金鑰登記的。 */
  noticeKeyOf(tripId) {
    return this.#database.readText(`notice_key_${tripId}`);
  }

  rememberNoticeKey(tripId, key) {
    this.#database.writeText(`notice_key_${tripId}`, key);
  }

  #viewKey(where) {
    return where === 'purchases' ? 'see_buy' : 'see';
  }
}
