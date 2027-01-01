import { describeStep } from '../../../../entities/itinerary/index.js';
import { nameWithQuantity, purchaseState, wishNote } from '../../../../entities/purchase/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { errand } from '../../../../features/choose-wish/index.js';
import { api, formatDuration, shortDate, toClock, weekdayOf } from '../../../../shared/api/index.js';
import { flag, h } from '../../../../shared/lib/index.js';
import { box, button, heading, highlightBox, icon, linkButton, note, tag } from '../../../../shared/ui/index.js';
import { tripLayout } from '../../../../widgets/trip-layout/index.js';
import { lockBox } from './lock-box.js';

/** 沒有選過哪一天，或是那一天已經不在行程裡，就看今天；不在旅行中就看第一天。 */
function shownDate(page, days) {
  const today = api.clock.today();
  if (days.includes(page.state.date)) return page.state.date;
  return days.includes(today) ? today : days[0];
}

function daySwitch(page, days, date) {
  const isAcrossMonths = new Set(days.map(day => day.slice(0, 7))).size > 1;
  const dayNumber = day => Number(day.slice(8));
  return h(
    'div',
    { class: 'days' },
    days.map(day =>
      h(
        'button',
        {
          type: 'button',
          'aria-pressed': flag(day === date),
          'aria-label': `${Number(day.slice(5, 7))}月${dayNumber(day)}日${api.planLocks.isLocked(currentTrip.id, day) ? '，已鎖定' : ''}`,
          onclick: () => page.replace('itinerary', { date: day })
        },
        h('b', {}, isAcrossMonths ? shortDate(day) : dayNumber(day)),
        h('span', {}, weekdayOf(day), api.planLocks.isLocked(currentTrip.id, day) && icon('lock', 11))
      )
    )
  );
}

function errandFor(page, purchase, money) {
  const wish = wishNote(purchase);
  const text = `幫${purchase.who}買${nameWithQuantity(purchase)}${wish ? `，${wish}` : ''}`;
  return errand(page, purchase, { text, amount: purchaseState(purchase, money) });
}

/** 打勾之後，上面的提醒會出現或消失，手指按的這一站不要跟著跳。 */
function toggle(page, { date, key, index }) {
  const top = () => document.querySelectorAll('.step')[index].getBoundingClientRect().top;
  const before = top();
  api.itinerary.toggle(currentTrip.id, date, key);
  page.redraw();
  scrollBy(0, top() - before);
}

const tickBox = (page, day, { key, isDone, index }) =>
  h(
    'button',
    {
      type: 'button',
      role: 'checkbox',
      class: 'tick-box',
      'aria-label': `${key}完成了`,
      'aria-checked': flag(isDone),
      onclick: () => toggle(page, { date: day.date, key, index })
    },
    h('span', { class: 'tick', 'aria-hidden': 'true' })
  );

const timeOf = step =>
  step.isLate ? [h('s', {}, step.time), ' ', h('span', { class: 'late' }, toClock(step.times.at))] : step.time || '時間還沒決定';

function stepRow(page, day, step, index) {
  const { money } = currentTrip;
  const open = () => page.open('stop', { date: day.date, key: step.key });
  const spent =
    step.entries.length > 0 &&
    tag(`花了 ${money.listTotals(api.expenses.totalsAt(currentTrip.id, { date: day.date, stop: step.key }))}`);
  return h(
    'div',
    { class: 'step' },
    day.isAssisted && tickBox(page, day, { ...step, index }),
    h(
      'section',
      { class: `box point${step.isDone ? ' past' : ''}`, onclick: event => !event.target.closest('button') && open() },
      h(
        'button',
        { type: 'button', class: 'about', onclick: open },
        h('b', {}, timeOf(step)),
        h('b', {}, step.label),
        describeStep(step).map(text => h('span', {}, text)),
        spent
      ),
      step.purchases.map(purchase => errandFor(page, purchase, money))
    )
  );
}

function delayBox(page, { date, delay }) {
  if (!delay) return null;
  const { id } = currentTrip;
  const change = work => () => {
    work();
    page.redraw();
  };
  if (delay.isFollowing) {
    const result = delay.minutes ? `最後會晚 ${formatDuration(delay.minutes)}到${delay.step.label}` : '最後還是可以準時';
    return box(
      h('p', {}, `已經照現在的時間重新排，${result}。`),
      button(
        '看原本的時間',
        change(() => api.itinerary.setFollowing(id, date, false)),
        { kind: 'link' }
      )
    );
  }
  return highlightBox(
    h('p', {}, h('b', {}, delay.step.label), `還沒打勾，比預定晚了 ${formatDuration(delay.minutes)}。`),
    h(
      'div',
      { class: 'pair' },
      button(
        '早就完成了',
        change(() => api.itinerary.markOnTime(id, date, delay.step.key))
      ),
      button(
        '照現在重新排',
        change(() => api.itinerary.setFollowing(id, date, true)),
        { kind: 'solid' }
      )
    )
  );
}

/** 行程寫在試算表裡，自己開的團可以直接打開來填。 */
function sheetLink() {
  const url = api.sheetLinks.itinerary(currentTrip.info);
  return url && linkButton('在試算表填行程', url);
}

export const itineraryPage = {
  name: 'itinerary',
  isLive: true,
  start: ({ date = '' }) => ({ date, isLater: false }),
  onTick: page => page.redraw(),
  render: page => {
    const { id, money } = currentTrip;
    const days = api.itinerary.days(id);
    const date = shownDate(page, days);
    const day = api.itinerary.day(id, date);
    const { header, bottom } = tripLayout(page);
    return {
      header,
      top: daySwitch(page, days, date),
      look: 'tight',
      main: [
        !day.steps.length && note('這天還沒有行程。'),
        sheetLink(),
        day.steps.length > 0 && lockBox(page, day),
        delayBox(page, day),
        day.steps.map((step, index) => stepRow(page, day, step, index)),
        day.unplaced.length > 0 && [heading('還沒決定在哪裡買'), day.unplaced.map(purchase => errandFor(page, purchase, money))]
      ],
      bottom
    };
  }
};
