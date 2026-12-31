/**
 * @typedef {{ id: string, key: string, me: string, title: string, solo?: boolean, local?: boolean | 'ask', first?: boolean, member?: string, tag?: string }} Trip
 * solo 是「只有我」的團；local 是私人的帳只存在這支手機，'ask' 是還沒問；first 是第一次進這一團；member 和 tag 見 member-service.js。
 */
export class TripRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  /** @returns {Trip[]} 最近打開的在最前面 */
  all() {
    return this.#database.read('trips', []);
  }

  find(id) {
    return this.all().find(trip => trip.id === id);
  }

  /** 存起來，但是不改變順序。 */
  update(trip) {
    const trips = this.all();
    this.#write(trips.some(t => t.id === trip.id) ? trips.map(t => (t.id === trip.id ? trip : t)) : [...trips, trip]);
  }

  /** 剛打開的，排到最前面。 */
  touch(trip) {
    this.#write([trip, ...this.all().filter(t => t.id !== trip.id)]);
  }

  remove(id) {
    this.#write(this.all().filter(trip => trip.id !== id));
    this.#database.remove(`state_${id}`);
  }

  stateOf(id) {
    return this.#database.read(`state_${id}`, null);
  }

  saveState(id, state) {
    this.#database.write(`state_${id}`, state);
  }

  #write(trips) {
    this.#database.write('trips', trips);
  }
}
