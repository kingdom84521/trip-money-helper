import { api, TAX_CURRENCY, TAX_RATES, TaxRate } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, chips, currencySwitch, heading, line, numberInput, textField } from '../../../../shared/ui/index.js';

const PERCENT = '%';

const feeField = (page, change) =>
  h(
    'div',
    { class: 'small-field' },
    h('label', { for: 'fee' }, '手續費'),
    numberInput({ id: 'fee', class: 'text', value: page.state.record.fee, onType: fee => page.type(change({ fee })) }),
    currencySwitch([PERCENT, TAX_CURRENCY], {
      value: page.state.record.feeUnit,
      label: '手續費的單位',
      isLight: true,
      onPick: feeUnit => page.set(change({ feeUnit }))
    })
  );

/** 要退稅的多填這些。只有當地用日圓的團才有。 */
export function refundSection(page) {
  const { record } = page.state;
  const change = patch => ({ record: { ...page.state.record, ...patch } });
  /** 同一家店用上次的手續費。 */
  const useKnownFee = () => {
    const known = !page.state.record.fee && api.refunds.query.lastFeeAt(page.state.record.store, record.id);
    if (known) page.type(change(known));
  };
  return box(
    heading('退稅'),
    textField('店名', {
      id: 'store',
      value: record.store,
      list: 'stores',
      onType: store => page.type(change({ store })),
      onchange: useKnownFee
    }),
    h(
      'datalist',
      { id: 'stores' },
      api.refunds.query.knownStores().map(value => h('option', { value }))
    ),
    chips(TAX_RATES, { value: record.tax, columns: TAX_RATES.length, onPick: tax => page.set(change({ tax })) }),
    record.tax === TaxRate.MIXED &&
      h(
        'div',
        { class: 'small-field' },
        h('label', { for: 'low' }, '8% 的金額'),
        numberInput({ id: 'low', class: 'text', value: record.low, onType: low => page.type(change({ low })) })
      ),
    page.live(previous => (previous?.querySelector('input').value === page.state.record.fee ? previous : feeField(page, change))),
    page.live(() =>
      line('預計退', { right: `${api.expenses.preview(page.state.record).refund.toLocaleString('en-US')} ${TAX_CURRENCY}` })
    )
  );
}
