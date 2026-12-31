import { photoImage } from '../../../../entities/purchase/index.js';
import { api } from '../../../../shared/api/index.js';
import { confirmButton, pageHeader } from '../../../../shared/ui/index.js';

/** 從正在編輯的那一頁拿掉這張圖片，按「記下來」才真的刪掉。 */
function drop(page) {
  const { photo, wish } = page.params;
  const { parentState } = page;
  const without = item => ({ ...item, photos: item.photos.filter(other => other.id !== photo.id) });
  const { purchase } = parentState;
  const next = purchase.wishes
    ? { ...purchase, wishes: purchase.wishes.map((item, index) => (index === wish ? without(item) : item)) }
    : without(purchase);
  parentState.purchase = api.purchases.query.editing.settle(next);
  page.back();
}

/** 看一張圖片。wish 是正在編輯第幾個志願，沒有就只能看。 */
export const photoPage = {
  name: 'photo',
  render: page => ({
    header: pageHeader(page, '圖片'),
    main: [
      photoImage(page.params.photo, 'whole', '代購的圖片'),
      page.params.wish !== undefined &&
        confirmButton(page, { text: '刪掉這張', confirm: '確定刪掉', onConfirm: () => drop(page) })
    ]
  })
};
