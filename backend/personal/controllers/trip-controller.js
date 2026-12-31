import { requireValid } from './validation.js';

const BAD_LINK = '這個網址不完整，請整串複製再貼一次。';

/** 我的團：開團、加入、分享。 */
export class TripController {
  #trips;
  #connection;
  #contexts;

  constructor({ trips, connection, contexts }) {
    this.#trips = trips;
    this.#connection = connection;
    this.#contexts = contexts;
  }

  /** 沒有要檢查的，直接用 TripService。 */
  get query() {
    return this.#trips;
  }

  /** 這一團現在的資料：成員、幣別、類別、我是誰。 */
  context(tripId) {
    return this.#contexts.of(tripId);
  }

  async create({ title, currency }) {
    requireValid(!title.trim() && '請填名稱。');
    return this.#connection.createSolo(title, currency);
  }

  async join(link) {
    return this.#trips.join(this.#parse(link));
  }

  /** 「只有我」的團變成一起的團。 */
  async turnShared(tripId, link) {
    return this.#connection.turnShared(tripId, this.#parse(link));
  }

  #parse(link) {
    const parsed = this.#trips.parseLink(link);
    requireValid(!parsed && BAD_LINK);
    return parsed;
  }
}
