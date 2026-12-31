import { currentTrip } from '../../../../entities/trip/index.js';
import { api, shortDate, weekdayOf } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, heading, muted, note } from '../../../../shared/ui/index.js';
import { colorCategories } from '../model/category-colors.js';
import { pieChart } from './pie-chart.js';

const FULL = 100;
const dot = look => h('span', { class: `dot ${look}`, 'aria-hidden': 'true' });
const colorDot = color => h('span', { class: 'dot', style: `background:${color}`, 'aria-hidden': 'true' });

const legendRow = (category, money) =>
  h(
    'div',
    { class: 'legend' },
    colorDot(category.color),
    h('span', { class: 'what' }, category.name),
    h('b', {}, money.withUnit(category.amount, money.local))
  );

function dayRow(day, { largest, money, onclick }) {
  const total = day.own + day.proxy;
  const bar = (amount, look) => amount > 0 && h('span', { class: look, style: `width:${(amount / largest) * FULL}%` });
  return h(
    'button',
    { type: 'button', class: 'day-bar', onclick },
    h('span', {}, `${shortDate(day.date)} ${weekdayOf(day.date)}`),
    h('span', { class: 'bars', 'aria-hidden': 'true' }, bar(day.own, 'own'), bar(day.proxy, 'proxy')),
    h('b', {}, money.format(total, money.local))
  );
}

/** 花在哪裡、每天花多少。都換成當地的錢，才能比大小。 */
export function analysisView(page) {
  const { id, money } = currentTrip;
  const { categories, days, proxy, total } = api.expenses.analyze(id);
  if (!total) return note('記了帳之後，這裡會畫出花在哪裡。');
  const colored = colorCategories(categories);
  const largest = Math.max(...days.map(day => day.own + day.proxy));
  const { received } = api.purchases.query.totals(id);
  return [
    !money.isSingle && muted(`下面都換算成${money.local}，用每一筆當時的匯率`),
    box(
      heading('花在哪裡'),
      pieChart(colored, total),
      h(
        'div',
        {},
        colored.map(category => legendRow(category, money))
      ),
      proxy > 0 &&
        h(
          'button',
          { type: 'button', class: 'legend received', onclick: () => page.reset('purchases', { tab: 'money' }) },
          h('span', { class: 'what' }, '代購已經收回'),
          h('b', {}, money.withUnit(received, money.local))
        )
    ),
    box(
      heading('每天花多少'),
      proxy > 0 && h('div', { class: 'keys' }, h('span', {}, dot('own'), '自己的'), h('span', {}, dot('proxy'), '代購')),
      h(
        'div',
        {},
        days.map(day => dayRow(day, { largest, money, onclick: () => page.set({ tab: 'list', scrollTo: day.date }) }))
      )
    )
  ];
}
