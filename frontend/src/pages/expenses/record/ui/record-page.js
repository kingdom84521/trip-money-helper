import { currentTrip } from '../../../../entities/trip/index.js';
import { api, TAX_CURRENCY, toNumber } from '../../../../shared/api/index.js';
import { flag, h } from '../../../../shared/lib/index.js';
import {
  actions,
  button,
  card,
  cardInput,
  chips,
  confirmButton,
  field,
  pageHeader,
  textField
} from '../../../../shared/ui/index.js';
import { locatePlace, placeRow } from './place-row.js';
import { chooseWhole, convertBought, followTotal, markWhole, purchasesSection } from './purchases-section.js';
import { refundSection } from './refund-section.js';
import { removeRecord, saveRecord } from '../model/save-record.js';
import { categoryField, paymentFields, splitSection } from './split-section.js';

const SHOPPING = '購物';

/** params：id 是修改哪一筆，purchase 是先選好的代購，draft 是整份填好的內容，date 和 stop 是在哪一天哪一站。 */
function start({ id, draft, purchase, date, stop }) {
  if (id) {
    const record = api.expenses.edit(id);
    return { record: { ...record, bought: markWhole(record) }, isBuying: record.bought.length > 0 };
  }
  if (draft) return { record: draft, isBuying: draft.bought.length > 0 };
  const isElsewhere = date && date !== api.clock.today();
  const record = { ...api.expenses.draft(currentTrip.id, { date, stop }), ...((stop || isElsewhere) && { auto: false }) };
  return { record: purchase ? { ...record, bought: chooseWhole(purchase) } : record, isBuying: Boolean(purchase) };
}

/** 換幣別時數字照匯率換算；換回來會是原本填的數字。 */
function switchCurrency(page, money, currency) {
  const { record, kept } = page.state;
  const isBack = kept?.shown === record.amount && kept.currency === currency;
  const convert = value =>
    money.convertToText(toNumber(value), currency, money.payForRate({ currency: money.local, pay: record.pay }));
  const amount = toNumber(record.amount) ? (isBack ? kept.amount : convert(record.amount)) : '';
  const isBoughtBack = isBack && kept.shownBought === JSON.stringify(record.bought);
  const bought = isBoughtBack ? kept.bought : convertBought(record.bought, { amount, convert });
  page.set({
    kept: {
      currency: record.currency,
      shown: amount,
      amount: record.amount,
      shownBought: JSON.stringify(bought),
      bought: record.bought
    },
    record: { ...record, currency, amount, bought }
  });
}

/** 大約多少本國的錢，以及用哪一個匯率。 */
function aboutText({ amount, currency, pay }, money) {
  if (money.isSingle) return '';
  const method = money.payForRate({ currency, pay });
  const rate = money.rates[method];
  if (!rate) return '現在讀不到匯率';
  const target = currency === money.local ? money.home : money.local;
  return `大約 ${money.withUnit(money.convert(toNumber(amount), target, method), target)}，${money.rateNames[method]} ${rate}`;
}

const amountCard = (page, money) =>
  card(
    cardInput({
      label: '付了多少',
      value: page.state.record.amount,
      money,
      currency: page.state.record.currency,
      onType: amount =>
        page.type({ record: { ...page.state.record, amount, bought: followTotal(page.state.record.bought, amount) } }),
      onCurrency: currency => switchCurrency(page, money, currency)
    }),
    page.live(() => h('p', { class: 'soft' }, toNumber(page.state.record.amount) ? aboutText(page.state.record, money) : ''))
  );

/** 幫別人買和要分帳不能一起選：代購的錢由那個人付，不會跟大家分。 */
function kindChips(page, { members, me, money, state }) {
  const { record, isBuying } = page.state;
  const change = (patch, more) => page.set({ record: { ...page.state.record, ...patch }, ...more });
  const isFirstShopping = !record.refund && !record.type && state.types.includes(SHOPPING);
  const kinds = [
    { label: '幫別人買', isOn: isBuying, patch: { split: false, bought: [] }, more: { isBuying: !isBuying } },
    members.length > 0 && {
      label: '要分帳',
      isOn: record.split,
      patch: { split: !record.split, bought: [], share: record.split ? [me] : [...members] },
      more: { isBuying: false }
    },
    money.local === TAX_CURRENCY && {
      label: '要退稅',
      isOn: record.refund,
      patch: { refund: !record.refund, ...(isFirstShopping && { type: SHOPPING }) }
    }
  ].filter(Boolean);
  return h(
    'div',
    { class: 'chips', style: `--columns:${kinds.length}` },
    kinds.map(({ label, isOn, patch, more }) =>
      h('button', { type: 'button', class: 'chip kind', 'aria-pressed': flag(isOn), onclick: () => change(patch, more) }, label)
    )
  );
}

/** 記錯團的時候換一團。名稱一樣的團加上順序分辨。 */
function tripField(page) {
  const trips = api.trips.list().filter(trip => trip.isLoaded && (trip.solo || trip.me));
  if (trips.length < 2) return null;
  const sorted = trips.sort((a, b) => (a.id < b.id ? -1 : 1));
  const labelOf = (trip, index) =>
    sorted.filter(other => other.title === trip.title).length > 1 ? `${trip.title}（${index + 1}）` : trip.title;
  return field(
    '哪一團',
    chips(
      sorted.map((trip, index) => ({ key: trip.id, label: labelOf(trip, index) })),
      {
        value: page.state.record.trip,
        columns: 1,
        isStrong: true,
        onPick: id => page.set({ record: api.expenses.changeTrip(page.state.record, id), nearby: [], isBuying: false })
      }
    )
  );
}

const saveButton = (page, text, { isSharing = false, kind = 'go' } = {}) =>
  button(page.isBusy ? '儲存中' : text, () => saveRecord(page, isSharing), { kind, disabled: page.isBusy });

const saveButtons = page =>
  page.live(() =>
    api.expenses.mustShare(page.state.record)
      ? actions(saveButton(page, '先存著', { kind: 'back' }), saveButton(page, '開放分攤', { isSharing: true }))
      : actions(saveButton(page, '記下來'))
  );

/** 還沒開始填的，日期和地點跟著時間走。 */
function follow(page) {
  const { record } = page.state;
  const next = api.expenses.follow(record);
  if (next.date === record.date) page.type({ record: { ...next, stop: page.state.nearby ? record.stop : next.stop } });
  else page.set({ record: next });
}

export const recordPage = {
  name: 'record',
  start,
  onShow: (page, { isReturning }) => !isReturning && !page.params.id && locatePlace(page),
  onTick: follow,
  render: page => {
    const { record, isBuying } = page.state;
    const isEditing = Boolean(page.params.id);
    const context = api.trips.context(record.trip);
    const { money, state } = context;
    return {
      header: pageHeader(page, isEditing ? '修改' : '記一筆'),
      top: amountCard(page, money),
      main: [
        textField('買了什麼', {
          id: 'item',
          value: record.item,
          placeholder: '可以之後再填',
          onType: item => page.type({ record: { ...page.state.record, item } })
        }),
        placeRow(page),
        categoryField(page, state.types),
        isEditing && !record.split && paymentFields(page),
        kindChips(page, context),
        isBuying && purchasesSection(page, money),
        record.split && splitSection(page, context),
        record.refund && refundSection(page),
        isEditing && tripField(page),
        isEditing && confirmButton(page, { text: '刪掉這筆', confirm: '確定刪掉', onConfirm: () => removeRecord(page) })
      ],
      footer: saveButtons(page)
    };
  }
};
