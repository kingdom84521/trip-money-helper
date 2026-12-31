import { nameWithQuantity } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { currencyChoice, inChosenCurrency } from '../../../../features/choose-currency/index.js';
import { renewInBackground } from '../../../../features/connect-google/index.js';
import { api, FeeRule, toNumber } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import {
  actions,
  amountField,
  box,
  button,
  card,
  cardAmount,
  chips,
  field,
  heading,
  labelled,
  line,
  numberInput,
  pageHeader
} from '../../../../shared/ui/index.js';

const WAYS = [
  { key: FeeRule.NONE, label: '不收' },
  { key: FeeRule.PERCENT, label: '抽 %' },
  { key: FeeRule.EACH, label: '每件定額' }
];
const COMMON_PERCENTS = ['5', '10', '15'].map(key => ({ key, label: `${key}%` }));

function percentField(page, change) {
  const quick = () =>
    chips(COMMON_PERCENTS, {
      value: String(toNumber(page.state.rule.pct)),
      columns: COMMON_PERCENTS.length,
      onPick: pct => page.set(change({ pct }))
    });
  return labelled(
    'percent',
    '東西的幾 %',
    h(
      'div',
      { class: 'percent' },
      numberInput({ id: 'percent', class: 'text', value: page.state.rule.pct, onType: pct => page.type(change({ pct })) }),
      page.live(quick)
    )
  );
}

function moneyField(page, { label, key, money, change, ...props }) {
  const { rule } = page.state;
  const currencyKey = `${key}Currency`;
  const convert = currency => {
    const amount = toNumber(page.state.rule[key]);
    return amount ? money.convertToText(amount, currency) : '';
  };
  return field(
    label,
    amountField({
      label,
      value: rule[key],
      money,
      currency: rule[currencyKey],
      onType: amount => page.type(change({ [key]: amount })),
      onCurrency: currency => page.set(change({ [currencyKey]: currency, [key]: convert(currency) })),
      ...props
    })
  );
}

async function save(page) {
  renewInBackground();
  if (await page.run(() => api.purchases.saveFeeRule(page.state.rule))) page.back();
}

/** 代購費怎麼收，每個人各自設定。 */
export const feeRulePage = {
  name: 'fee-rule',
  start: ({ who }) => ({ rule: api.purchases.query.feeRule(currentTrip.id, who) }),
  render: page => {
    const { money } = currentTrip;
    const { rule } = page.state;
    const choice = currencyChoice(page, 'purchases');
    const show = amount => money.withUnit(inChosenCurrency(amount, choice.value).amount, choice.value);
    const change = patch => ({ rule: { ...page.state.rule, ...patch } });
    const preview = () => api.purchases.query.previewFee(page.state.rule);
    return {
      header: pageHeader(page, `${rule.who}的代購費`),
      top: page.live(() =>
        card(h('p', {}, '代購費'), cardAmount(money, inChosenCurrency(preview().total, choice.value), choice))
      ),
      main: [
        field(
          '怎麼收',
          chips(WAYS, { value: rule.how, columns: WAYS.length, isStrong: true, onPick: how => page.set(change({ how })) })
        ),
        rule.how === FeeRule.PERCENT && [
          percentField(page, change),
          moneyField(page, { label: '每件最低收多少', key: 'low', money, change, placeholder: '沒有最低' })
        ],
        rule.how === FeeRule.EACH && moneyField(page, { label: '每件收多少', key: 'each', money, change }),
        rule.how !== FeeRule.NONE &&
          page.live(() =>
            box(
              heading('算出來'),
              preview().pieces.map(({ item, each, total }) =>
                line(nameWithQuantity(item), { sub: `每件 ${show(each)}`, right: show(total) })
              )
            )
          )
      ],
      footer: actions(button('記下來', () => save(page), { kind: 'go', disabled: page.isBusy }))
    };
  }
};
