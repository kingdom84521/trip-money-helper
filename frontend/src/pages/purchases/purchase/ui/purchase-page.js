import { expectedAmount, nameWithQuantity, photoStrip, purchaseAmount } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import {
  activeWishIndex,
  api,
  isBought,
  longDate,
  quantityOf,
  toNumber,
  wishesOf,
  wishLabel
} from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, button, card, checkbox, heading, muted, note, pageHeader } from '../../../../shared/ui/index.js';

function boughtCard(page, purchase, money) {
  const record = purchase.expense && api.expenses.find(purchase.expense);
  /** 改版以前直接填實際花費的，沒有對到哪一筆帳。 */
  const undo = () => {
    api.purchases.markUnbought(purchase.id);
    page.redraw();
  };
  return card(
    h('p', {}, `買了：${purchase.name}`),
    h('p', { class: 'big' }, purchaseAmount(purchase, money)),
    record
      ? button('看那筆帳', () => page.open('record', { id: record.id }), { kind: 'outline' })
      : button('還沒買', undo, { kind: 'outline' })
  );
}

const pendingCard = (page, purchase, money) =>
  card(
    expectedAmount(purchase, money),
    !purchase.none && button('記一筆', () => page.open('record', { purchase: purchase.id }), { kind: 'white' })
  );

/** 有排志願序的時候，現在要買的那一個框起來，其他的小一點。 */
function lookOf(purchase, wish, isActive) {
  if (!purchase.wishes) return '';
  if (isActive) return 'chosen';
  return wish.out ? 'wish gone' : 'wish';
}

function wishBox(page, purchase, { wish, index, money }) {
  const isActive = index === Math.max(0, activeWishIndex(purchase));
  const look = lookOf(purchase, wish, isActive);
  const price = toNumber(wish.price) * quantityOf(wish);
  const setSoldOut = soldOut => {
    api.purchases.setSoldOut(purchase.id, index, soldOut);
    page.redraw();
  };
  return h(
    'section',
    { class: `box ${look}` },
    h(
      'div',
      { class: 'line' },
      heading(purchase.wishes ? wishLabel(index) : '要買的'),
      !isBought(purchase) && checkbox('沒有賣', { checked: wish.out, onChange: setSoldOut })
    ),
    h(
      'div',
      { class: 'line' },
      h('b', { class: 'copyable' }, nameWithQuantity(wish)),
      price > 0 && h('b', {}, money.withUnit(price, wish.currency))
    ),
    wish.photos?.length > 0 &&
      h(
        'div',
        { class: 'photos' },
        photoStrip(wish.photos, {
          look: look.startsWith('wish') ? 'thumb' : 'shot',
          onOpen: photo => page.open('photo', { photo })
        })
      )
  );
}

/** 看一樣代購。在店裡只要勾「沒有賣」，或是按「記一筆」。 */
export const purchasePage = {
  name: 'purchase',
  isLive: true,
  render: page => {
    const purchase = api.purchases.find(page.params.id);
    if (!purchase) return { header: pageHeader(page, '代購'), main: note('這一樣已經刪掉了。') };
    const { money } = currentTrip;
    const { date, stop } = purchase;
    return {
      header: pageHeader(page, `幫${purchase.who}買的`),
      top: isBought(purchase) ? boughtCard(page, purchase, money) : pendingCard(page, purchase, money),
      main: [
        (date || stop) && muted([date && longDate(date), stop].filter(Boolean).join('，')),
        wishesOf(purchase).map((wish, index) => wishBox(page, purchase, { wish, index, money }))
      ],
      footer: actions(button('編輯', () => page.open('purchase-edit', { id: purchase.id }), { kind: 'back' }))
    };
  }
};
