import { OrderState, shortDate } from '../../../shared/api/index.js';
import { h } from '../../../shared/lib/index.js';
import { row, tag } from '../../../shared/ui/index.js';

/** 已經付了幾成。 */
export const progressBar = (percent, { isDark = false } = {}) =>
  h('div', { class: `bar${isDark ? ' dark' : ''}`, 'aria-hidden': 'true' }, h('div', { style: `width:${percent}%` }));

function stateTag(order, money) {
  switch (order.status) {
    case OrderState.I_OWE:
      return tag(`你要給 ${money.withUnit(order.iOwe.amount, order.iOwe.currency)}`, { isHot: true });
    case OrderState.THEY_OWE:
      return tag(`${order.waitingFor} 個人沒結清`, { isHot: true });
    case OrderState.SETTLED:
      return tag('已結清');
    default:
      return null;
  }
}

/** 一筆已經分好的消費，以及跟自己的關係。 */
export const orderRow = (order, { money, onclick }) =>
  row(order.item, {
    sub: `${shortDate(order.date)}，總共 ${money.withUnit(order.amount, order.currency)}`,
    tags: [stateTag(order, money)],
    onclick
  });

/** 還有人要認領的消費。 */
export const waitingOrderBox = (order, { money, onclick }) =>
  h(
    'button',
    { type: 'button', class: 'box ask', onclick },
    h('span', { class: 'line' }, h('b', {}, order.item), h('b', {}, money.withUnit(order.amount, order.currency))),
    progressBar(order.percent, { isDark: true }),
    h(
      'span',
      { class: 'tags' },
      order.isShort && tag(`還差 ${money.withUnit(order.left, order.currency)}`, { isHot: true }),
      order.flag && tag('多出待認領', { isHot: true })
    )
  );
