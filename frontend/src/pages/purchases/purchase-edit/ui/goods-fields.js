import { photoStrip } from '../../../../entities/purchase/index.js';
import { api, quantityOf, toNumber, wishLabel } from '../../../../shared/api/index.js';
import { h, shrinkPicture } from '../../../../shared/lib/index.js';
import { amountField, button, field, heading, labelled, textField } from '../../../../shared/ui/index.js';

const LONGEST_QUANTITY = '4';

const currentWish = (page, index) => page.state.purchase.wishes?.[index] || page.state.purchase;

/** 改這一個志願。沒有排志願序的話，就是改代購本身。 */
function changeWish(purchase, index, patch) {
  if (!purchase.wishes) return { ...purchase, ...patch };
  return { ...purchase, wishes: purchase.wishes.map((wish, i) => (i === index ? { ...wish, ...patch } : wish)) };
}

/** 數量只改數字本身，不重畫，才不會把正在按的按鈕換掉。 */
function quantityField(page, { id, index, wish, edit }) {
  const type = qty => page.type(edit({ qty }));
  const input = h('input', {
    id,
    class: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    maxlength: LONGEST_QUANTITY,
    value: wish.qty,
    oninput: () => type(input.value.replace(/\D/g, '')),
    onblur: () => show(quantityOf(currentWish(page, index)))
  });
  const show = quantity => {
    input.value = String(Math.max(1, quantity));
    type(input.value);
  };
  const step = (text, label, by) => button(text, () => show(quantityOf(currentWish(page, index)) + by), { 'aria-label': label });
  return labelled(id, '數量', h('div', { class: 'count' }, step('−', '少一個', -1), input, step('＋', '多一個', 1)));
}

function photoField(page, { wish, index, edit }) {
  const add = files =>
    page.run(async () => {
      for (const file of files) {
        const photo = await api.photos.add(await shrinkPicture(file));
        const current = currentWish(page, index);
        Object.assign(page.state, edit({ photos: [...(current.photos || []), photo] }));
      }
    });
  const picker = h('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    hidden: true,
    onchange: ({ target }) => add([...target.files])
  });
  return field(
    '圖片',
    h(
      'div',
      { class: 'photos' },
      photoStrip(wish.photos || [], { onOpen: photo => page.open('photo', { photo, wish: index }) }),
      button(page.isBusy ? '正在加' : '加圖片', () => picker.click(), { disabled: page.isBusy }),
      picker
    )
  );
}

/** 買什麼、單價、數量、圖片。 */
export function goodsFields(page, { wish, index, money }) {
  const edit = patch => ({ purchase: api.purchases.query.editing.settle(changeWish(page.state.purchase, index, patch)) });
  const convert = currency => {
    const price = toNumber(currentWish(page, index).price);
    return price ? money.convertToText(price, currency) : '';
  };
  const prefix = page.state.purchase.wishes ? `${wishLabel(index)}的` : '';
  return [
    textField('買什麼', {
      id: `name${index}`,
      value: wish.name,
      placeholder: '例如：薯條餅乾禮盒',
      onType: name => page.type(edit({ name }))
    }),
    field(
      '單價',
      amountField({
        label: `${prefix}單價`,
        value: wish.price,
        money,
        currency: wish.currency,
        onType: price => page.type(edit({ price })),
        onCurrency: currency => page.set(edit({ currency, price: convert(currency) }))
      })
    ),
    quantityField(page, { id: `quantity${index}`, index, wish, edit }),
    photoField(page, { wish, index, edit })
  ];
}

export function wishBox(page, { wish, index, money, isActive }) {
  const { editing } = api.purchases.query;
  return h(
    'section',
    { class: `box${isActive ? ' chosen' : ''}`, 'aria-label': wishLabel(index) },
    heading(wishLabel(index)),
    goodsFields(page, { wish, index, money }),
    h(
      'div',
      { class: 'pair' },
      index > 0 && button('往前移', () => page.set({ purchase: editing.moveWishUp(page.state.purchase, index) })),
      button('刪掉這個志願', () => page.set({ purchase: editing.removeWish(page.state.purchase, index) }))
    )
  );
}
