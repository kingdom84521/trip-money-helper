import { formatTyped, roundToCents, toNumber } from '../../common/numbers.js';

/**
 * 一樣代購。有排志願序的多一個 wishes，外層的 name、price、qty、amount、currency、photos 永遠是現在輪到的那一個志願。
 * none 是全部都沒有賣；real 是實際花費，從記帳來；expense 是那一筆帳。
 * @typedef {{ id: string, name: string, price: string, qty: string, amount: string, currency: string, photos: object[], out?: boolean }} Wish
 * @typedef {Wish & { trip: string, kind: 'item', who: string, wishes?: Wish[], none?: boolean, real: string, realCurrency: string, rate?: number, date: string, stop: string, expense?: string }} Purchase
 */

export const PurchaseKind = Object.freeze({ ITEM: 'item', FEE: 'fee', RULE: 'rule', RECEIVED: 'got' });
export const MAX_WISHES = 9;

const ORDINALS = '一二三四五六七八九';
export const wishLabel = index => `第${ORDINALS[index]}志願`;

export const wishesOf = purchase => purchase.wishes || [purchase];
export const quantityOf = wish => Number(/\d+/.exec(wish.qty)?.[0]) || 1;
export const photosOf = purchase => wishesOf(purchase).flatMap(wish => wish.photos || []);

/** 輪到第幾個志願，全部都沒有賣就是 -1。沒有排志願序也是 -1。 */
export const activeWishIndex = purchase => (purchase.wishes || []).findIndex(wish => !wish.out);
export const activeWishLabel = purchase => (purchase.wishes && !purchase.none ? wishLabel(activeWishIndex(purchase)) : '');
export const nextWishOf = purchase => (purchase.wishes || []).slice(activeWishIndex(purchase) + 1).find(wish => !wish.out);

export const isBought = purchase => toNumber(purchase.real) > 0;
export const isPending = purchase => !isBought(purchase) && !purchase.none;

/** 小計永遠是單價乘數量。以前的紀錄只有小計，就反過來算單價。 */
function withSubtotal(wish) {
  const quantity = quantityOf(wish);
  const priced =
    wish.price === undefined
      ? {
          ...wish,
          qty: String(quantity),
          price: toNumber(wish.amount) ? formatTyped(roundToCents(toNumber(wish.amount) / quantity)) : ''
        }
      : wish;
  const subtotal = toNumber(priced.price) * quantity;
  return { ...priced, amount: subtotal ? formatTyped(roundToCents(subtotal)) : '' };
}

/** 重新算小計，並把外層換成現在輪到的志願。 */
export function settlePurchase(purchase) {
  const { none, ...rest } = purchase;
  if (rest.kind !== PurchaseKind.ITEM) return purchase;
  if (!rest.wishes) {
    const single = withSubtotal(rest);
    return single.out ? { ...single, none: true, real: '', amount: '' } : single;
  }
  const wishes = rest.wishes.map(withSubtotal);
  const active = wishes.findIndex(wish => !wish.out);
  const { name, price, qty, amount, currency, photos = [] } = wishes[Math.max(0, active)];
  const settled = { ...rest, wishes, name, price, qty, amount, currency, photos };
  return active < 0 ? { ...settled, amount: '', none: true, real: '' } : settled;
}

const withWishes = (purchase, change) =>
  settlePurchase(purchase.wishes ? { ...purchase, wishes: purchase.wishes.map(change) } : change(purchase, 0));

/** 勾「沒有賣」，或是取消。 */
export const markSoldOut = (purchase, index, soldOut) =>
  withWishes(purchase, (wish, i) => (i === index ? { ...wish, out: soldOut } : wish));

/** 改買某一個志願：排在它前面的都不要了。再選一次正在買的那一個，就是放棄它、換下一個。 */
export function chooseWish(purchase, index) {
  const givingUp = purchase.wishes ? index === activeWishIndex(purchase) : !purchase.out;
  return withWishes(purchase, (wish, i) => {
    const out = i === index ? givingUp : Boolean(wish.out) || (!givingUp && i < index);
    return { ...wish, out };
  });
}

const wishFrom = (purchase, id) => ({
  id,
  name: purchase.name,
  price: purchase.price || '',
  qty: purchase.qty || '1',
  amount: purchase.amount,
  currency: purchase.currency,
  photos: purchase.photos || [],
  ...(purchase.out && { out: true })
});

export function addWish(purchase, createId) {
  const wishes = purchase.wishes || [wishFrom(purchase, createId())];
  const blank = wishFrom({ name: '', amount: '', currency: purchase.currency }, createId());
  return settlePurchase({ ...purchase, wishes: [...wishes, blank] });
}

/** 只剩一個志願就不用排了。 */
function collapse(purchase) {
  if (purchase.wishes.length > 1) return settlePurchase(purchase);
  const { wishes, out, ...rest } = purchase;
  const { id, ...last } = wishes[0] || wishFrom({ name: '', amount: '', currency: purchase.currency }, '');
  return settlePurchase({ ...rest, ...last });
}

export const removeWish = (purchase, index) => collapse({ ...purchase, wishes: purchase.wishes.filter((_, i) => i !== index) });

export function moveWishUp(purchase, index) {
  const wishes = [...purchase.wishes];
  [wishes[index - 1], wishes[index]] = [wishes[index], wishes[index - 1]];
  return settlePurchase({ ...purchase, wishes });
}

const tidy = text => (text || '').replace(/\s+/g, ' ').trim();
const isBlank = wish => !wish.name && !toNumber(wish.price) && !(wish.photos || []).length;

/** 存之前整理：去掉多的空白和完全沒有填的志願。 */
export function tidyPurchase(purchase) {
  const clean = wish => ({ ...wish, name: tidy(wish.name), qty: String(quantityOf(wish)) });
  const named = { ...clean(purchase), who: tidy(purchase.who) };
  return named.wishes
    ? collapse({ ...named, wishes: named.wishes.map(clean).filter(wish => !isBlank(wish)) })
    : settlePurchase(named);
}

export function validatePurchase(purchase) {
  if (!purchase.who) return '請填誰要的。';
  return wishesOf(purchase).some(wish => !wish.name) ? '請填買什麼。' : '';
}
