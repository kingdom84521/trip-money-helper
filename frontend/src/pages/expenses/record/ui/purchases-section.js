import { nameWithQuantity, purchaseAmount } from '../../../../entities/purchase/index.js';
import { api, formatTyped, roundToCents, toNumber } from '../../../../shared/api/index.js';
import { flag, h } from '../../../../shared/lib/index.js';
import { button, muted, numberInput } from '../../../../shared/ui/index.js';

/**
 * 這筆帳裡幫別人買的是哪幾樣、各花多少，剩下的是自己的。
 * 只選一樣的時候先當作整筆都是它的（isWhole），金額跟著總金額走，改過就不再跟。
 */
const whole = (id, amount) => ({ id, amount, isWhole: true });

export function followTotal(bought, amount) {
  return bought.map(item => (item.isWhole ? { ...item, amount } : item));
}

/** 存起來的帳沒有記 isWhole，看金額就知道：只有一樣，而且跟總金額一樣。 */
export function markWhole({ bought, amount }) {
  const isWhole = bought.length === 1 && toNumber(bought[0].amount) === toNumber(amount);
  return isWhole ? [whole(bought[0].id, amount)] : bought;
}

/** 換幣別的時候一起換算。原本沒有超過總金額，四捨五入之後就不能超過，多的從最後一樣扣掉。 */
export function convertBought(bought, { amount, convert }) {
  const converted = followTotal(bought, amount).map(item =>
    item.isWhole || !toNumber(item.amount) ? item : { ...item, amount: convert(item.amount) }
  );
  const excess = converted.reduce((sum, item) => sum + toNumber(item.amount), 0) - toNumber(amount);
  const isRounding = excess > 0 && excess < converted.length; // 差更多就是真的填錯了，留給使用者改
  return isRounding ? takeFromLast(converted, excess) : converted;
}

const takeFromLast = (bought, excess) =>
  bought.map((item, index) =>
    index === bought.length - 1 ? { ...item, amount: formatTyped(roundToCents(toNumber(item.amount) - excess)) } : item
  );

function toggle(record, id) {
  const { bought, amount } = record;
  if (bought.some(item => item.id === id)) return bought.filter(item => item.id !== id);
  if (!bought.length) return [whole(id, amount)];
  return [...bought.map(item => (item.isWhole ? { id: item.id, amount: '' } : item)), { id, amount: '' }];
}

/** 預先選好一樣，例如從那一樣代購按「記一筆」進來。 */
export const chooseWhole = id => [whole(id, '')];

function choice(page, purchase, money) {
  const { record } = page.state;
  const picked = record.bought.find(item => item.id === purchase.id);
  const change = bought => ({ record: { ...page.state.record, bought } });
  const type = amount =>
    page.type(change(page.state.record.bought.map(item => (item.id === purchase.id ? { id: item.id, amount } : item))));
  return h(
    'div',
    { class: 'pick' },
    h(
      'button',
      {
        type: 'button',
        role: 'checkbox',
        'aria-checked': flag(picked),
        onclick: () => page.set(change(toggle(page.state.record, purchase.id)))
      },
      h('span', { class: 'tick', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'what' },
        h('b', {}, nameWithQuantity(purchase)),
        h('span', { class: 'muted' }, `${purchase.who}，預期 ${purchaseAmount({ ...purchase, real: '' }, money)}`)
      )
    ),
    picked && amountInput(page, purchase, type)
  );
}

/** 整筆都是它的時候，數字跟著上面的總金額變；自己打過就留著打的。 */
function amountInput(page, { id, name }, onType) {
  const current = () => page.state.record.bought.find(item => item.id === id);
  return page.live(previous =>
    previous && !current()?.isWhole
      ? previous
      : numberInput({ class: 'text', 'aria-label': `${name}花了多少`, value: current().amount, onType })
  );
}

export function purchasesSection(page, money) {
  const { record } = page.state;
  const { id, trip, date, stop } = record;
  const choices = api.purchases.choices(trip, { recordId: id, date, stop });
  const add = button('加一樣', () => page.open('purchase-edit', {}));
  if (!choices.length) return h('section', { class: 'box' }, muted('沒有還沒買的代購。'), add);
  const rest = () =>
    toNumber(page.state.record.amount) - page.state.record.bought.reduce((sum, item) => sum + toNumber(item.amount), 0);
  return [
    h(
      'section',
      { class: 'picks' },
      choices.map(purchase => choice(page, purchase, money)),
      record.bought.length > 0 &&
        page.live(() =>
          h(
            'div',
            { class: 'rest' },
            h('span', {}, '剩下的是自己的'),
            h('b', {}, money.withUnit(Math.max(0, rest()), page.state.record.currency))
          )
        )
    )
  ];
}
