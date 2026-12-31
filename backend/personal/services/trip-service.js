import { ApiError, ErrorKind } from '../../common/api-error.js';
import { netTotals } from '../domain/expense-ledger.js';
import { PurchaseKind } from '../domain/purchase.js';
import { EMPTY_STATE } from './trip-contexts.js';
import { privateKey } from './sync/file-keys.js';

export const HOME_CURRENCY = Object.freeze({ name: '台幣', unit: '元', digits: 0, code: 'TWD' });
const WITHOUT_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];
const CENTS = 2;
const ID = /^[\w-]{20,200}$/;
const KEY = /^[\w-]+$/;
const LEGACY_PARTS = ['', 'buy', 'plan'];
const MOVED_PARTS = ['', 'buy'];

/** 我的團。solo 是只有自己的；其他的是一起的，資料在那趟旅行的試算表。 */
export class TripService {
  #trips;
  #contexts;
  #records;
  #purchases;
  #marks;
  #ledger;
  #account;
  #rates;
  #createId;

  constructor({ trips, contexts, records, purchases, marks, ledger, account, rates, createId }) {
    this.#trips = trips;
    this.#contexts = contexts;
    this.#records = records;
    this.#purchases = purchases;
    this.#marks = marks;
    this.#ledger = ledger;
    this.#account = account;
    this.#rates = rates;
    this.#createId = createId;
  }

  find(id) {
    return this.#trips.find(id);
  }

  has(id) {
    return Boolean(this.#trips.find(id));
  }

  list() {
    return this.#trips.all().map(trip => {
      const context = this.#contexts.of(trip.id);
      const isMine = context.isLoaded && (trip.solo || trip.me);
      return {
        ...trip,
        isLoaded: context.isLoaded,
        members: context.members,
        waiting: context.orders.filter(order => order.open).length,
        spent: isMine ? context.money.listTotals(netTotals(context.entries, context.money)) : ''
      };
    });
  }

  /** 剛打開的排到最前面。 */
  touch(id) {
    this.#trips.touch(this.#trips.find(id));
  }

  /** 網址的 s 是哪一趟旅行，k 是通行碼，me 是第幾個人。看不懂就回傳 null。 */
  parseLink(text) {
    const params = new URLSearchParams(text.replace(/^[^?]*/, ''));
    const id = params.get('s') || '';
    const key = params.get('k') || '';
    if (!ID.test(id) || !KEY.test(key)) return null;
    const slot = params.get('me') || '';
    return { id, key, slot: /^\d+$/.test(slot) ? Number(slot) : null };
  }

  /** 先確定真的連得到那份試算表，才加進我的團。 */
  async join({ id, key }) {
    const known = this.#trips.find(id);
    const trip = { me: '', title: '', ...known, id, key };
    const state = await this.#ledger.probe(trip);
    if (!state.names.length) throw new ApiError(ErrorKind.REJECTED, '試算表還沒有填成員，請先在「分帳設定」填名字。');
    this.#trips.touch({ ...trip, title: state.title });
    this.#trips.saveState(id, state);
    return this.#trips.find(id);
  }

  createSolo(title, currency) {
    const currencies = currency.code === HOME_CURRENCY.code ? [HOME_CURRENCY] : [this.#toCurrency(currency), HOME_CURRENCY];
    return this.addSolo({ id: `solo-${this.#createId()}`, title: title.trim(), currencies });
  }

  addSolo({ id, title, currencies }) {
    const trip = { id, key: '', me: '', title, solo: true };
    this.#trips.saveState(id, { ...EMPTY_STATE, title, currencies });
    this.#trips.update(trip);
    return trip;
  }

  /** 換手機帶回來的團：先放進清單，再讀大家的帳。讀不到也沒關係，點進去會再讀一次。 */
  async addShared({ id, key, me, title }) {
    if (this.has(id)) return;
    this.#trips.update({ id, key, me, title, local: false });
    await this.refresh(id).catch(() => {});
  }

  /** 舊的試算表裡的紀錄，內容看得出是哪一種就收進來。 */
  adoptBackups(found) {
    const known = found.filter(item => item?.trip);
    this.#records.merge(known.filter(item => item.date && !item.kind && 'item' in item));
    this.#purchases.merge(known.filter(item => Object.values(PurchaseKind).includes(item.kind)));
  }

  /** 只有沒有任何紀錄的團可以刪。 */
  canRemove(id) {
    const { trip, records, purchases, state } = this.#contexts.of(id);
    return Boolean(trip.solo) && !records.length && !purchases.length && !(state.plan || []).length;
  }

  /** 只從這支手機拿掉，不會動到試算表。 */
  forget(id) {
    this.#trips.remove(id);
  }

  remove(id) {
    this.#trips.remove(id);
    this.#account.update(account => ({ gone: [...account.gone, id] }));
  }

  /** 換成最新的資料。只有自己的團要自己查匯率。 */
  async refresh(id) {
    const trip = this.#trips.find(id);
    if (trip.solo) await this.#refreshRates(trip);
    else await this.#ledger.load(id);
  }

  /** 把每一團換成最新的，自己分擔的金額才會對。連不上的留著上次的。 */
  async refreshOthers(openId) {
    const others = this.#trips.all().filter(trip => !trip.solo && trip.id !== openId);
    await Promise.allSettled(others.map(trip => this.refresh(trip.id)));
  }

  /** 選自己是誰。第一次進這一團就記著，之後要問私人的帳存在哪裡、要不要通知。 */
  chooseMember(id, name) {
    const trip = this.#trips.find(id);
    const isFirst = !trip.me;
    this.#trips.update({ ...trip, me: name, ...(isFirst && { first: true, local: trip.local ?? 'ask' }) });
  }

  finishWelcome(id) {
    const { first, ...trip } = this.#trips.find(id);
    this.#trips.update(trip);
  }

  /** 私人的帳：true 只存在這支手機，false 存到自己的試算表。 */
  setLocal(id, local) {
    this.#trips.update({ ...this.#trips.find(id), local });
  }

  needsStorageChoice(id) {
    const { solo, local } = this.#trips.find(id);
    return !solo && (local === 'ask' || (local !== true && !this.#account.isConnected));
  }

  /** 「只有我」的團變成一起的團，紀錄全部搬過去。 */
  turnShared(fromId, toId) {
    const from = this.#contexts.of(fromId);
    const names = this.#contexts.of(toId).money.names;
    if (from.money.names.some(name => !names.includes(name)))
      throw new ApiError(ErrorKind.REJECTED, `試算表的「分帳設定」要選跟這一團一樣的幣別：${from.money.names.join('、')}。`);
    this.#records.moveTrip(fromId, toId);
    this.#purchases.moveTrip(fromId, toId);
    this.#marks.moveTrip(fromId, toId);
    this.#moveFiles(from.trip, this.#trips.find(toId));
    this.#trips.remove(fromId);
    this.setLocal(toId, false);
  }

  #moveFiles(from, to) {
    const { files } = this.#account.get();
    if (!files[from.id]) return;
    this.#account.update(account => {
      const { [from.id]: file, ...otherFiles } = account.files;
      const keyOf = (trip, part) => [trip.id, part].filter(Boolean).join(':');
      const oldKeys = LEGACY_PARTS.map(part => keyOf(from, part));
      const kept = Object.entries(account.tabs).filter(([key]) => !oldKeys.includes(key));
      const moved = MOVED_PARTS.filter(part => account.tabs[keyOf(from, part)]).map(part => [
        keyOf(to, part),
        account.tabs[keyOf(from, part)]
      ]);
      return {
        files: { ...otherFiles, [privateKey(to)]: file },
        turned: { ...account.turned, [from.id]: privateKey(to) },
        tabs: Object.fromEntries([...kept, ...moved])
      };
    });
  }

  /** 讀不到匯率就用上次的。等匯率的時候行程可能已經同步過了，所以寫的時候再讀一次。 */
  async #refreshRates(trip) {
    const { state } = this.#contexts.of(trip.id);
    if (state.currencies.length === 1) return;
    try {
      const rates = await this.#rates.latest(state.currencies[0].code);
      this.#trips.saveState(trip.id, { ...this.#trips.stateOf(trip.id), ...rates });
    } catch {
      /* 之後打開會再讀 */
    }
  }

  #toCurrency({ name, code }) {
    return { name, unit: name, digits: WITHOUT_CENTS.includes(code) ? 0 : CENTS, code };
  }
}
