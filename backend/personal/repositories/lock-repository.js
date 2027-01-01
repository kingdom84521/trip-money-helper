const NAME = 'locks';

/** 「只有我」的團鎖定的行程：{ 哪一團: { 日期: { steps, rides } } }。一起的團存在後端。 */
export class LockRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  of(tripId) {
    return this.#read()[tripId] ?? {};
  }

  save(tripId, days) {
    this.#database.write(NAME, { ...this.#read(), [tripId]: days });
  }

  remove(tripId) {
    const { [tripId]: removed, ...others } = this.#read();
    this.#database.write(NAME, others);
  }

  #read() {
    return this.#database.read(NAME, {});
  }
}
