import { entryAtStopRow, openEntry } from '../../../../entities/expense/index.js';
import { describeStep } from '../../../../entities/itinerary/index.js';
import { holdHint, nameWithQuantity, purchaseState, thumbnail, wishNote } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { otherWishRows, purchasePress } from '../../../../features/choose-wish/index.js';
import { api, longDate } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, box, button, heading, headingWith, linkButton, note, pageHeader, row } from '../../../../shared/ui/index.js';

const purchaseRows = (page, purchase, money) => [
  row(nameWithQuantity(purchase), {
    sub: [purchase.who, wishNote(purchase)].filter(Boolean).join('，'),
    before: thumbnail(purchase),
    right: purchaseState(purchase, money),
    press: purchasePress(page, purchase)
  }),
  otherWishRows(page, purchase, money)
];

const aboutBox = (step, date) =>
  box(
    h('b', { class: 'copyable' }, `${longDate(date)} ${step.time || '時間還沒決定'}`),
    describeStep(step).map(text => h('p', { class: 'copyable' }, text)),
    (step.map || step.info) &&
      h('div', { class: 'pair' }, step.map && linkButton('地圖', step.map), step.info && linkButton('查班次', step.info))
  );

/** 行程裡的一站：怎麼走、在這裡花的、要幫別人買的。 */
export const stopPage = {
  name: 'stop',
  isLive: true,
  onTick: page => page.redraw(),
  render: page => {
    const { date, key } = page.params;
    const { id, money } = currentTrip;
    const step = api.itinerary.step(id, date, key);
    if (!step) return { header: pageHeader(page, key), main: note('行程已經改過，找不到這一站了。') };
    const { entries, purchases } = step;
    return {
      header: pageHeader(page, step.label),
      look: 'tight',
      main: [
        aboutBox(step, date),
        entries.length > 0 && [
          heading('在這裡花的'),
          entries.map(entry => entryAtStopRow(entry, { money, onclick: () => openEntry(page, entry) }))
        ],
        headingWith(
          `要幫別人買的${holdHint(purchases)}`,
          button('加一樣', () => page.open('purchase-edit', { date, stop: key }))
        ),
        purchases.map(purchase => purchaseRows(page, purchase, money))
      ],
      footer:
        api.clock.isOpen(date) && actions(button('在這裡記一筆', () => page.open('record', { date, stop: key }), { kind: 'go' }))
    };
  }
};
