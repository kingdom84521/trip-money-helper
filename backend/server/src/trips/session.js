import { openDatabase } from '../database/open-database.js';
import { Ledger } from '../ledger/ledger.js';
import { Locks } from '../ledger/locks.js';
import { Orders } from '../ledger/orders.js';
import { Owing } from '../ledger/owing.js';
import { People } from '../ledger/people.js';
import { Notices } from '../push/notices.js';
import { Phones } from '../push/phones.js';
import { SheetView } from '../views/sheets/sheet-view.js';

const DONE_KEPT_MS = 21_600_000; // 同一個請求六小時內只算一次

const recentOnly = (done, now) => Object.fromEntries(Object.entries(done).filter(([, { at }]) => now - at < DONE_KEPT_MS));

/** 把讀進來的試算表當作資料庫打開。回傳 MikroORM 的 EntityManager。 */
export const entityManagerOf = (workbook, { sources, view }) =>
  openDatabase({ workbook, sources, subscribers: [new SheetView({ workbook, layout: view })] }).em.fork();

/** 一趟旅行的帳，加上不放在試算表的事（哪支手機是誰、哪些手機要通知、哪些請求做過了）。 */
export class Session {
  #done;
  #publish;

  /** saved 是上次 toSave 的內容。kind 見 kinds.js。 */
  constructor({ workbook, kind, saved = {}, bank, today, push, pushKeys, createId, now, isOwner = () => false, places }) {
    const ledger = new Ledger({
      em: entityManagerOf(workbook, kind),
      title: workbook.title,
      today,
      createRates: kind.createRates(bank)
    });
    this.workbook = workbook;
    this.ledger = ledger;
    this.loadedAt = now;
    this.pushKey = pushKeys.public;
    this.people = new People({ ledger, claims: saved.claims, createId });
    this.orders = new Orders(ledger);
    this.owing = new Owing(ledger, this.orders);
    this.locks = new Locks({ ledger, days: saved.locks, isOwner });
    this.phones = new Phones({ push, keys: pushKeys, list: saved.phones });
    this.notices = new Notices();
    this.places = places;
    this.#done = recentOnly(saved.done ?? {}, now);
    this.#publish = kind.publish;
  }

  /** 從資料表讀進來，順便補上之前查不到的匯率。 */
  async open() {
    await this.ledger.load();
    await this.settle();
    return this;
  }

  /** 每次讀進來或改過之後：補匯率，更新給人看的結果。 */
  async settle() {
    await this.ledger.fillRates();
    this.#publish(this.workbook, this.ledger);
  }

  /** 這個請求做過了就是當時的結果。 */
  resultOf(id) {
    return this.#done[id]?.result;
  }

  remember(id, result, now) {
    this.#done = { ...this.#done, [id]: { at: now, result } };
  }

  get toSave() {
    return { claims: this.people.claims, locks: this.locks.saved, phones: this.phones.saved, done: this.#done };
  }
}
