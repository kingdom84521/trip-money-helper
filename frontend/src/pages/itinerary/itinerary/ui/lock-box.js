import { currentTrip } from '../../../../entities/trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, highlightBox, icon, muted } from '../../../../shared/ui/index.js';

const pair = (...buttons) => h('div', { class: 'pair' }, buttons);
const bold = text => h('p', {}, h('b', {}, text));

/** 有要注意的地方就先看過，沒有就直接鎖定。 */
function lock(page, date) {
  if (api.planLocks.issues(currentTrip.id, date).length) page.open('plan-check', { date });
  else page.run(() => api.planLocks.lock(currentTrip.id, date));
}

function changeText({ added, removed }) {
  const parts = [added.length && `多了${added.join('、')}`, removed.length && `少了${removed.join('、')}`].filter(Boolean);
  return parts.length ? `${parts.join('，')}。` : '有幾站的時間或內容不一樣了。';
}

function changedBox(page, date, change) {
  const keep = () => {
    api.planLocks.keep(currentTrip.id, date);
    page.redraw();
  };
  return highlightBox(
    bold('試算表的行程改過了'),
    h('p', {}, changeText(change)),
    pair(
      button('先不要', keep, { disabled: page.isBusy }),
      button('換成新的', () => lock(page, date), { kind: 'solid', disabled: page.isBusy })
    )
  );
}

const lockedRow = (page, date, canLock) =>
  h(
    'div',
    { class: 'locked' },
    h('b', {}, icon('lock', 18), '已鎖定'),
    canLock &&
      button('解除', () => page.run(() => api.planLocks.unlock(currentTrip.id, date)), { kind: 'link', disabled: page.isBusy })
  );

const todayBox = (page, date) =>
  highlightBox(
    bold('今天的行程排好了嗎？'),
    pair(
      button('還沒', () => page.set({ isLater: true }), { disabled: page.isBusy }),
      button('鎖定今天', () => lock(page, date), { kind: 'solid', disabled: page.isBusy })
    )
  );

const openBox = (page, date) =>
  box(
    h('p', {}, '排好了就鎖定，到那天會幫你算時間，還有記是在哪裡花的。'),
    button('鎖定這天', () => lock(page, date), { kind: 'solid', disabled: page.isBusy })
  );

/** 這一天鎖定了沒。只有開團的人可以鎖定，其他人只看得到現在是不是鎖定的。過去的日子不用再鎖定。 */
export function lockBox(page, { date, isToday }) {
  const { planLocks, clock } = api;
  const { id } = currentTrip;
  const canLock = planLocks.canLock(id);
  if (planLocks.isLocked(id, date)) {
    const change = planLocks.change(id, date);
    return [change && changedBox(page, date, change), lockedRow(page, date, canLock)];
  }
  if (planLocks.isAssisted(id, date) || date < clock.today()) return null;
  if (!canLock) return muted('這天還沒鎖定，時間可能會再改。');
  return isToday && !page.state.isLater ? todayBox(page, date) : openBox(page, date);
}
