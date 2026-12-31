/** 開發人員模式：哪一個帳號可以用、現在有沒有打開。 */
export class DeveloperRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  get() {
    return this.#database.read('dev', {});
  }

  save(state) {
    this.#database.write('dev', state);
  }

  /** 上次查到是 contributor 的信箱，不是就是空的。 */
  get contributor() {
    return this.#database.readText('contributor');
  }

  set contributor(email) {
    this.#database.writeText('contributor', email);
  }
}
