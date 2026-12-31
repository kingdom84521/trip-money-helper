import { currentTrip } from '../../../../entities/trip/index.js';
import { api, toNumber } from '../../../../shared/api/index.js';
import { actions, button, muted, pageHeader, row } from '../../../../shared/ui/index.js';

export const shippingPage = {
  name: 'shipping',
  isLive: true,
  render: page => {
    const { id, money } = currentTrip;
    const fees = api.purchases.query.shippingFees(id);
    return {
      header: pageHeader(page, '運費'),
      isTight: true,
      main: [
        !fees.length && muted('還沒有運費。有的話，會照每個人買的金額分。'),
        fees.map(fee =>
          row(fee.name, {
            sub: fee.who ? `算在${fee.who}身上` : '所有代購的人一起分',
            right: money.withUnit(toNumber(fee.amount), fee.currency),
            onclick: () => page.open('shipping-edit', { id: fee.id })
          })
        )
      ],
      footer: actions(button('加運費', () => page.open('shipping-edit', {}), { kind: 'go' }))
    };
  }
};
