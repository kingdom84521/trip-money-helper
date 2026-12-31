import { activeWishIndex, api, isBought, toNumber, wishLabel } from '../../../shared/api/index.js';
import { nameWithQuantity, thumbnail } from '../../../entities/purchase/index.js';
import { animateMoves, h, pressable } from '../../../shared/lib/index.js';
import { row, showToast } from '../../../shared/ui/index.js';

function describeChoice(purchase) {
  if (purchase.none) return purchase.wishes ? '都沒有賣，不用買了' : '沒有賣，不用買了';
  return purchase.wishes ? `改買${wishLabel(activeWishIndex(purchase))}` : '還是要買';
}

/** 長按：正在買的那一個就放棄，換下一個；其他的就換成買它。買到的不能換。 */
function choose(page, purchase, index) {
  if (isBought(purchase)) return;
  const change = work =>
    animateMoves(() => {
      work();
      page.redraw();
    });
  change(() => api.purchases.query.choose(purchase.id, index));
  const chosen = api.purchases.query.find(purchase.id);
  showToast(describeChoice(chosen), { undo: () => change(() => api.purchases.query.restore(purchase)) });
}

const moveKey = (purchase, index) => `${purchase.id}:${purchase.wishes ? purchase.wishes[index].id : 0}`;
const shownIndex = purchase => Math.max(0, activeWishIndex(purchase));

/** 清單上的代購：按一下打開，長按換志願。回傳要放在按鈕上的 props。 */
export const purchasePress = (page, purchase, index = shownIndex(purchase)) => ({
  'data-move': moveKey(purchase, index),
  ...pressable({ onPress: () => page.open('purchase', { id: purchase.id }), onHold: () => choose(page, purchase, index) })
});

/** 現在要買的那一個下面，用小一點的列出其他志願。買到了就不用看。 */
export function otherWishRows(page, purchase, money) {
  if (!purchase.wishes || isBought(purchase)) return [];
  return purchase.wishes.map((wish, index) => {
    if (index === shownIndex(purchase)) return null;
    return row(nameWithQuantity(wish), {
      sub: `${wishLabel(index)}${wish.out ? '，沒有賣' : ''}`,
      before: thumbnail(wish),
      right: toNumber(wish.amount) > 0 && money.withUnit(toNumber(wish.amount), wish.currency),
      press: purchasePress(page, purchase, index),
      look: `wish${wish.out ? ' gone' : ''}`
    });
  });
}

/** 行程裡一樣要買的東西。 */
export const errand = (page, purchase, { text, amount }) =>
  h(
    'button',
    { type: 'button', class: 'errand', ...purchasePress(page, purchase) },
    thumbnail(purchase),
    h('span', { class: 'what' }, text),
    h('b', {}, amount)
  );
