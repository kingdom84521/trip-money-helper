import { Places } from './places.js';
import { TripPlaces } from './trip-places.js';

const KEY = 'places';

/** 一團問過的地點存在哪裡。座標最多存 30 天，時間到了就算沒有人打開也會刪掉。 */
export class PlaceKeeper {
  #storage;
  #deps;
  #trip = null;
  #lastSaved = '';

  /** deps 是 { maps, takeLookups, now } */
  constructor(storage, deps) {
    this.#storage = storage;
    this.#deps = deps;
  }

  async open() {
    if (this.#trip) return this.#trip;
    const { maps, takeLookups, now } = this.#deps;
    const known = (await this.#storage.get(KEY)) ?? {};
    this.#lastSaved = JSON.stringify(known);
    this.#trip = new TripPlaces(new Places({ gateway: maps, budget: takeLookups, now, known }));
    return this.#trip;
  }

  /** 新的地點去問 Google 地圖。讀的時候才問，記帳不用等它。 */
  async prepare({ ledger, locks, today }) {
    const trip = await this.open();
    await trip.prepare({ plan: ledger.plan(), locks: locks.saved, wishes: ledger.wishes(), today });
    await this.#save(trip.saved);
  }

  async forgetOld() {
    await this.#save((await this.open()).saved);
  }

  async #save(saved) {
    const text = JSON.stringify(saved);
    if (text === this.#lastSaved) return;
    await this.#storage.put(KEY, saved);
    this.#lastSaved = text;
    const ends = Object.values(saved).flatMap(({ until }) => until ?? []);
    if (ends.length) await this.#storage.setAlarm(Math.min(...ends));
  }
}
