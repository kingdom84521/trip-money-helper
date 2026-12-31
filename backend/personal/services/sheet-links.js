import { fileKey, tabKey } from './sync/file-keys.js';

/** 直接打開自己試算表的那一個分頁。還沒建立就是空的。 */
export class SheetLinks {
  #account;

  constructor(account) {
    this.#account = account;
  }

  expenses(trip) {
    return this.#link(trip, '', false);
  }

  itinerary(trip) {
    return trip.solo ? this.#link(trip, 'plan', true) : '';
  }

  #link(trip, part, isPublic) {
    const { files, tabs } = this.#account.get();
    const file = files[fileKey(trip, isPublic)];
    const tab = tabs[tabKey(trip, part)];
    return file ? `https://docs.google.com/spreadsheets/d/${file}/edit${tab ? `#gid=${tab.sheet}` : ''}` : '';
  }
}
