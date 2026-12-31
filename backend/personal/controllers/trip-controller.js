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

  find(id) {
    return this.#trips.find(id);
  }

  has(id) {
    return this.#trips.has(id);
  }

  list() {
    return this.#trips.list();
  }

  /** 剛打開的排到最前面。 */
  touch(id) {
    return this.#trips.touch(id);
  }

  /** 看不懂的網址回傳 null。 */
  parseLink(text) {
    return this.#trips.parseLink(text);
  }

  /** 換成最新的資料。 */
  refresh(id) {
    return this.#trips.refresh(id);
  }

  refreshOthers(openId) {
    return this.#trips.refreshOthers(openId);
  }

  chooseMember(id, name) {
    return this.#trips.chooseMember(id, name);
  }

  finishWelcome(id) {
    return this.#trips.finishWelcome(id);
  }

  needsStorageChoice(id) {
    return this.#trips.needsStorageChoice(id);
  }

  setLocal(id, local) {
    return this.#trips.setLocal(id, local);
  }

  canRemove(id) {
    return this.#trips.canRemove(id);
  }

  remove(id) {
    return this.#trips.remove(id);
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
