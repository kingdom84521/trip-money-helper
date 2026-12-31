import { expenseRow, openEntry, unfinishedRow } from '../../../../entities/expense/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api, longDate, TAX_CURRENCY } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { bigNumber, button, card, deeperRow, heading, note, tabs } from '../../../../shared/ui/index.js';
import { tripLayout } from '../../../../widgets/trip-layout/index.js';
import { analysisView } from './analysis.js';

const TABS = [
  { key: 'list', label: '明細' },
  { key: 'analysis', label: '分析' }
];

function spentCard(money) {
  const totals = api.expenses.totals(currentTrip.id);
  return card(
    h('p', { class: 'soft' }, '我花了'),
    h(
      'div',
      { class: 'each' },
      money.names
        .filter((name, index) => !index || totals[name])
        .map(name => bigNumber(money.format(totals[name], name), money.unitOf(name), 'small'))
    )
  );
}

function refundRow(page) {
  const { id, context } = currentTrip;
  if (!context.records.some(record => record.refund)) return null;
  const expected = api.refunds.query.expectedTotal(id);
  return deeperRow('退稅', `預計拿回 ${expected.toLocaleString('en-US')} ${TAX_CURRENCY}`, () => page.open('refund'));
}

function dayHeading(page, date, money) {
  const text = `${longDate(date)}花了 ${money.listTotals(api.expenses.totalsOn(currentTrip.id, date))}`;
  const isPlanned = api.itinerary.isPlanned(currentTrip.id, date);
  return h(
    'div',
    { class: 'heading', id: `on-${date}` },
    heading(text),
    isPlanned && button('行程', () => page.reset('itinerary', { date }), { kind: 'link' })
  );
}

function listView(page) {
  const { id, money } = currentTrip;
  const entries = api.expenses.list(id);
  const unfinished = entries.filter(entry => entry.missing.length > 0);
  const finished = entries.filter(entry => !entry.missing.length);
  const days = [...new Set(finished.map(entry => entry.date))];
  const open = entry => ({ money, onclick: () => openEntry(page, entry) });
  return [
    refundRow(page),
    !entries.length && note('還沒有記帳。按下面的＋記一筆。'),
    unfinished.length > 0 && [heading('待整理'), unfinished.map(entry => unfinishedRow(entry, open(entry)))],
    days.map(date => [
      dayHeading(page, date, money),
      finished.filter(entry => entry.date === date).map(entry => expenseRow(entry, open(entry)))
    ])
  ];
}

export const expensesPage = {
  name: 'expenses',
  isLive: true,
  start: ({ tab = 'list' }) => ({ tab }),
  render: page => {
    const { header, bottom } = tripLayout(page);
    const { tab, scrollTo } = page.state;
    if (scrollTo) {
      Object.assign(page.state, { scrollTo: '' });
      requestAnimationFrame(() => document.getElementById(`on-${scrollTo}`)?.scrollIntoView());
    }
    return {
      header,
      top: [spentCard(currentTrip.money), tabs(TABS, { value: tab, onPick: key => page.replace('expenses', { tab: key }) })],
      isTight: true,
      main: tab === 'analysis' ? analysisView(page) : listView(page),
      bottom
    };
  }
};
