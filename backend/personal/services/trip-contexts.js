import { CurrencyBook } from '../../common/currency-book.js';
import { expenseEntries } from '../domain/expense-ledger.js';
import { PurchaseKind } from '../domain/purchase.js';

export const HOME_CURRENCY = Object.freeze({ name: '台幣', unit: '元', digits: 0, code: 'TWD' });

/** 還沒讀到團裡的資料，或是「只有我」的團一開始的樣子。跟一起的團用同一種格式。 */
export const EMPTY_STATE = Object.freeze({
  names: [],
  types: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
  methods: [],
  currencies: [{ name: '日圓', unit: '日圓', digits: 0, code: 'JPY' }, HOME_CURRENCY],
  rates: {},
  rateNames: {},
  debts: [],
  orders: [],
  spends: []
});

/** 一團現在的資料。每次要用就重新拿，不會改到裡面的內容。 */
class TripContext {
  constructor({ trip, state, records, purchases }) {
    this.trip = trip;
    this.isLoaded = Boolean(state);
    this.state = { ...EMPTY_STATE, ...state };
    this.me = trip.me || '';
    this.members = this.state.names;
    this.money = new CurrencyBook(this.state);
    this.records = records;
    this.purchases = purchases;
  }

  get person() {
    return { me: this.me, money: this.money, members: this.members };
  }

  get orders() {
    return this.state.orders || [];
  }

  get sharedExpenses() {
    return this.state.spends || [];
  }

  get entries() {
    return expenseEntries(this.records, this.sharedExpenses, this.person);
  }

  get items() {
    return this.purchases.filter(purchase => purchase.kind === PurchaseKind.ITEM);
  }
}

export class TripContexts {
  #trips;
  #records;
  #purchases;

  constructor({ trips, records, purchases }) {
    this.#trips = trips;
    this.#records = records;
    this.#purchases = purchases;
  }

  of(tripId) {
    const trip = this.#trips.find(tripId);
    if (!trip) return null;
    return new TripContext({
      trip,
      state: this.#trips.stateOf(tripId),
      records: this.#records.forTrip(tripId),
      purchases: this.#purchases.forTrip(tripId)
    });
  }
}
