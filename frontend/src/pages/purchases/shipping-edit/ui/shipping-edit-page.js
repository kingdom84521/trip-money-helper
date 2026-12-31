import { currentTrip } from '../../../../entities/trip/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { api, toNumber } from '../../../../shared/api/index.js';
import {
  actions,
  button,
  card,
  cardInput,
  chips,
  confirmButton,
  field,
  pageHeader,
  textField
} from '../../../../shared/ui/index.js';

const EVERYONE = { key: '', label: '所有人' };
const COLUMNS = 3;

async function save(page) {
  renewInBackground();
  if (await page.run(() => api.purchases.save(page.state.fee))) page.back();
}

function remove(page) {
  api.purchases.query.remove(page.params.id);
  page.back();
}

export const shippingEditPage = {
  name: 'shipping-edit',
  start: ({ id }) => ({ fee: id ? api.purchases.query.find(id) : api.purchases.query.draftFee(currentTrip.id) }),
  render: page => {
    const { id, money } = currentTrip;
    const { fee } = page.state;
    const isEditing = Boolean(page.params.id);
    const change = patch => ({ fee: { ...page.state.fee, ...patch } });
    const convert = currency =>
      toNumber(page.state.fee.amount) ? money.convertToText(toNumber(page.state.fee.amount), currency) : '';
    const buyers = [...new Set(api.purchases.query.items(id).map(item => item.who))];
    return {
      header: pageHeader(page, isEditing ? '修改運費' : '加運費'),
      top: card(
        cardInput({
          label: '運費',
          value: fee.amount,
          money,
          currency: fee.currency,
          onType: amount => page.type(change({ amount })),
          onCurrency: currency => page.set(change({ currency, amount: convert(currency) }))
        })
      ),
      main: [
        textField('什麼運費', {
          id: 'name',
          value: fee.name,
          placeholder: '例如：行李加購、宅配',
          onType: name => page.type(change({ name }))
        }),
        buyers.length > 0 &&
          field(
            '分給誰',
            chips([EVERYONE, ...buyers.map(name => ({ key: name, label: name }))], {
              value: fee.who,
              columns: COLUMNS,
              isStrong: true,
              onPick: who => page.set(change({ who }))
            })
          ),
        isEditing && confirmButton(page, { text: '刪掉', confirm: '確定刪掉', onConfirm: () => remove(page) })
      ],
      footer: actions(button('記下來', () => save(page), { kind: 'go', disabled: page.isBusy }))
    };
  }
};
