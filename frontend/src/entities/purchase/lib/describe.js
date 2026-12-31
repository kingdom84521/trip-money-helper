import { activeWishLabel, isBought, isPending, quantityOf, toNumber } from '../../../shared/api/index.js';

export const nameWithQuantity = wish => `${wish.name}${quantityOf(wish) > 1 ? ` ×${quantityOf(wish)}` : ''}`;

/** 買的時候看的金額：填什麼幣別就寫什麼幣別，不換算。 */
export const purchaseAmount = (purchase, money) =>
  isBought(purchase)
    ? money.withUnit(toNumber(purchase.real), purchase.realCurrency || purchase.currency)
    : money.withUnit(toNumber(purchase.amount), purchase.currency);

/** 「都沒有賣」「花了多少」或「預期多少」。 */
export function purchaseState(purchase, money) {
  if (purchase.none) return '都沒有賣';
  if (isBought(purchase)) return `花了 ${purchaseAmount(purchase, money)}`;
  return toNumber(purchase.amount) ? `預期 ${purchaseAmount(purchase, money)}` : '還沒填金額';
}

/** 還沒買、有排志願序的，寫現在輪到第幾志願。 */
export const wishNote = purchase => (isPending(purchase) ? activeWishLabel(purchase) : '');

/** 告訴使用者長按可以做什麼。沒有還沒買的就不用說。 */
export function holdHint(purchases) {
  const pending = purchases.filter(isPending);
  if (!pending.length) return '';
  return pending.some(purchase => purchase.wishes) ? '（長按換志願）' : '（沒有賣就長按）';
}
