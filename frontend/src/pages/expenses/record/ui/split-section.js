import { api, PAY_METHODS, toNumber } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import {
  amountField,
  box,
  button,
  checkbox,
  chips,
  columnsForNames,
  dateField,
  field,
  heading
} from '../../../../shared/ui/index.js';

const CATEGORY_COLUMNS = 4;

export const categoryField = (page, types) =>
  field(
    '類別',
    chips(types, {
      value: page.state.record.type,
      columns: CATEGORY_COLUMNS,
      onPick: type => page.set({ record: { ...page.state.record, type } })
    })
  );

/** 怎麼付和哪一天放在同一排。 */
export function paymentFields(page) {
  const { record } = page.state;
  const change = patch => page.set({ record: { ...page.state.record, ...patch }, kept: null });
  return h(
    'div',
    { class: 'pay' },
    field(
      '怎麼付',
      chips(PAY_METHODS, { value: record.pay, columns: PAY_METHODS.length, onPick: pay => change({ pay, rate: 0 }) })
    ),
    dateField({
      value: record.date,
      max: api.expenses.latestDate(record),
      onChange: date => page.set({ record: api.expenses.changeDate(page.state.record, date), place: null })
    })
  );
}

/** 我付了多少。沒有改過就是全付，會跟著總金額變。 */
function myPayment(page, money) {
  const { record } = page.state;
  const isOwn = record.changed && !record.settled;
  const currency = isOwn ? record.mineCurrency || record.currency : record.currency;
  const change = patch => ({ record: { ...page.state.record, ...patch, changed: true } });
  const shownValue = () => {
    const { amount, mine, changed, settled } = page.state.record;
    if (settled) return money.format(api.expenses.preview(page.state.record).paid, currency);
    return changed ? mine : amount;
  };
  const input = () =>
    amountField({
      label: '我付了多少',
      value: shownValue(),
      money,
      currency,
      disabled: record.settled,
      onType: mine => page.type(change({ mine, mineCurrency: currency })),
      onCurrency: next =>
        page.set(
          change({ mine: money.convertToText(toNumber(shownValue()), next, money.payForRate(record)), mineCurrency: next })
        )
    });
  return page.live(previous => (previous && page.state.record.changed && !record.settled ? previous : input()));
}

export function splitSection(page, { money, members, me }) {
  const { record } = page.state;
  const change = patch => page.set({ record: { ...page.state.record, ...patch } });
  const isEveryone = members.every(name => record.share.includes(name));
  const isAlone = record.share.length === 1 && record.share[0] === me;
  const toggle = name =>
    record.share.includes(name)
      ? record.share.filter(other => other !== name)
      : members.filter(other => other === name || record.share.includes(other));
  const quick = isEveryone ? { text: '只有我', share: [me] } : { text: '所有人', share: [...members] };
  return [
    box(heading('我付了'), myPayment(page, money), paymentFields(page)),
    box(
      h(
        'div',
        { class: 'heading' },
        heading('誰要一起分'),
        button(quick.text, () => change({ share: quick.share }), { kind: 'link' })
      ),
      chips(members, {
        value: record.share,
        columns: columnsForNames(members),
        onPick: name => change({ share: toggle(name) }),
        isStrong: true
      }),
      h(
        'div',
        { class: 'pair' },
        checkbox('有人要多出', { checked: record.flag && !isAlone, disabled: isAlone, onChange: flag => change({ flag }) }),
        checkbox('各付各的', { checked: record.settled && !isAlone, disabled: isAlone, onChange: settled => change({ settled }) })
      )
    ),
    page.live(() => summary(page.state.record, money))
  ];
}

/** 每個人要分多少，或是還差多少要人認領。 */
function summary(record, money) {
  const { unpaid, each } = api.expenses.preview(record);
  const show = amount => money.withUnit(amount, record.currency);
  const result = () => {
    if (!record.share.length) return ['還沒選誰要分', '—'];
    if (unpaid > 0) return ['還差', show(unpaid)];
    if (record.flag) return ['多出', '待認領'];
    return [`${record.share.length} 個人分，每人`, show(each)];
  };
  const [label, value] = result();
  return h('div', { class: 'line' }, h('span', {}, label), h('b', {}, value));
}
