import { fileKey, groupKey, tabKey } from './sync/file-keys.js';

const urlOf = file => `https://docs.google.com/spreadsheets/d/${file}/edit`;

/** 直接打開自己試算表的那一個分頁。還沒建立就是空的。 */
export class SheetLinks {
  #account;

  constructor(account) {
    this.#account = account;
  }

  expenses(trip) {
    return this.#link(trip, '', false);
  }

  /** 一起的團只有開團的人打得開。 */
  itinerary(trip) {
    if (trip.solo) return this.#link(trip, 'plan', true);
    const file = this.#account.get().files[groupKey(trip)];
    return file ? urlOf(file) : '';
  }

  #link(trip, part, isPublic) {
    const { files, tabs } = this.#account.get();
    const file = files[fileKey(trip, isPublic)];
    const tab = tabs[tabKey(trip, part)];
    return file ? urlOf(file) + (tab ? `#gid=${tab.sheet}` : '') : '';
  }
}
