import { activeWishIndex, toNumber, wishLabel } from '../../../shared/api/index.js';
import { h } from '../../../shared/lib/index.js';
import { bigNumber } from '../../../shared/ui/index.js';

/** 卡片上寫現在要買哪一個、預期多少。 */
export function expectedAmount(purchase, money) {
  if (purchase.none) return h('p', { class: 'state' }, purchase.wishes ? '都沒有賣，不用買' : '沒有賣，不用買');
  const label = purchase.wishes
    ? `現在要買${wishLabel(activeWishIndex(purchase))}${purchase.name ? `：${purchase.name}` : ''}`
    : '預期小計';
  return h(
    'div',
    {},
    h('p', {}, label),
    bigNumber(money.format(toNumber(purchase.amount), purchase.currency), money.unitOf(purchase.currency))
  );
}
