import { renameInRecord } from '../domain/expense-record.js';

/** 以前的名字換成現在的。名單上現在就有的名字不動。 */
export function currentNames(people) {
  const names = new Set(people.map(person => person.name));
  const renamed = new Map(people.flatMap(person => person.was.map(old => [old, person.name])));
  return name => (names.has(name) ? name : renamed.get(name) || name);
}

/** 團裡有人改了名字，這支手機裡記的也要跟著改。tag 是那個人不會變的代號。 */
export class Membership {
  #trips;
  #records;

  constructor({ trips, records }) {
    this.#trips = trips;
    this.#records = records;
  }

  follow(tripId) {
    const trip = this.#trips.find(tripId);
    const { people } = this.#trips.stateOf(tripId) || {};
    if (!trip || !people) return;
    const me = people.find(person => person.tag === trip.tag);
    if (me && me.name !== trip.me) this.#trips.update({ ...trip, me: me.name });
    if (!people.some(person => person.was.length)) return;
    const currentName = currentNames(people);
    this.#records.change(record => renameInRecord(record, tripId, currentName));
  }
}
