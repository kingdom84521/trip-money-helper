import { nameWithQuantity, purchaseAmount, thumbnail } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api, isPending, shortDate } from '../../../../shared/api/index.js';
import { note, pageHeader, row, tag } from '../../../../shared/ui/index.js';

/** 買好的，以及都沒有賣、不用買的。 */
export const boughtPage = {
  name: 'bought',
  render: page => {
    const { id, money } = currentTrip;
    const finished = api.purchases.query.items(id).filter(purchase => !isPending(purchase));
    return {
      header: pageHeader(page, '買了'),
      isTight: true,
      main: [
        !finished.length && note('還沒有買好的。'),
        finished.map(purchase =>
          row(nameWithQuantity(purchase), {
            sub: [purchase.who, purchase.date && shortDate(purchase.date)].filter(Boolean).join('，'),
            before: thumbnail(purchase),
            tags: [purchase.none && tag('都沒有賣')],
            right: !purchase.none && purchaseAmount(purchase, money),
            onclick: () => page.open('purchase', { id: purchase.id })
          })
        )
      ]
    };
  }
};
