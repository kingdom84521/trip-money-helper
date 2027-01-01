import { Asked } from '../ledger/asked.js';
import { findRenamedItems, fingerprints } from '../ledger/item-renames.js';
import { Locks } from '../ledger/locks.js';
import { Orders } from '../ledger/orders.js';
import { Owing } from '../ledger/owing.js';
import { People } from '../ledger/people.js';
import { Notices } from '../push/notices.js';
import { Phones } from '../push/phones.js';

const DONE_KEPT_MS = 21_600_000; // 同一個請求六小時內只算一次

const recentOnly = (done, now) => Object.fromEntries(Object.entries(done).filter(([, { at }]) => now - at < DONE_KEPT_MS));

/** 讀進來的一份試算表，加上只有後端知道的事（誰是誰、哪些手機要通知、哪些請求做過了）。 */
export class Session {
  #done;

  /** saved 是上次 toSave 的內容。 */
  constructor({ workbook, book, saved = {}, push, pushKeys, createId, now, isOwner = () => false, places }) {
    this.workbook = workbook;
    this.book = book;
    this.loadedAt = now;
    this.pushKey = pushKeys.public;
    this.people = new People({ book, list: saved.people, createId });
    this.orders = new Orders(book);
    this.owing = new Owing(book, this.orders);
    this.asked = new Asked({ book, people: this.people, list: saved.asked });
    this.locks = new Locks({ book, days: saved.locks, isOwner });
    this.phones = new Phones({ push, keys: pushKeys, list: saved.phones });
    this.notices = new Notices();
    this.places = places;
    this.#done = recentOnly(saved.done ?? {}, now);
    this.seenItems = saved.items ?? [];
  }

  /** 有人直接在試算表改過的地方，跟著整理好。 */
  async tidy() {
    const renames = findRenamedItems(this.seenItems, this.book.expenses());
    this.book.renameItems(renames);
    this.asked.renameItems(renames);
    this.people.settle();
    await this.book.refresh();
  }

  /** 這個請求做過了就是當時的結果。 */
  resultOf(id) {
    return this.#done[id]?.result;
  }

  remember(id, result, now) {
    this.#done = { ...this.#done, [id]: { at: now, result } };
  }

  get toSave() {
    return {
      people: this.people.saved,
      asked: this.asked.saved,
      locks: this.locks.saved,
      phones: this.phones.saved,
      items: fingerprints(this.book.expenses()),
      done: this.#done
    };
  }
}
