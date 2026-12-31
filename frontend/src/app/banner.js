import { currentTrip } from '../entities/trip/index.js';
import { api } from '../shared/api/index.js';
import { h } from '../shared/lib/index.js';

const offlineBar = () =>
  !navigator.onLine &&
  h('p', { class: 'offline', role: 'status' }, currentTrip.isOpen ? '現在沒有網路，看到的是上次的資料。' : '現在沒有網路。');

/** 解除時間限制的時候，上面一直有一條，才不會忘記關。 */
const developerBar = onTurnOff =>
  api.developer.isUnlocked &&
  h(
    'div',
    { class: 'developer' },
    h('b', {}, '時間限制已解除，記的帳是真的'),
    h('button', { type: 'button', onclick: onTurnOff }, '關掉')
  );

/** 每一頁最上面的提醒。 */
export const createBanner = redraw => () => {
  const turnOff = () => {
    api.developer.setUnlocked(false);
    redraw();
  };
  return h('div', { class: 'banner' }, offlineBar(), developerBar(turnOff));
};
