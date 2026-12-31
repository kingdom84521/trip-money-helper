import { currentTrip } from '../../../entities/trip/index.js';
import { h } from '../../../shared/lib/index.js';
import { icon } from '../../../shared/ui/index.js';

const TABS = [
  { name: 'itinerary', label: '行程' },
  { name: 'expenses', label: '花費' },
  { name: 'record', label: '記一筆', isAction: true },
  { name: 'split', label: '分帳', isSharedOnly: true },
  { name: 'purchases', label: '代購' }
];

function navigationButton(page, { name, label, isAction }) {
  if (isAction)
    return h('button', { type: 'button', class: 'add', 'aria-label': label, onclick: () => page.open(name) }, icon('add', 28));
  const isCurrent = page.entry.name === name;
  return h(
    'button',
    { type: 'button', 'aria-current': isCurrent ? 'page' : null, onclick: () => !isCurrent && page.reset(name) },
    icon(name, 26),
    label
  );
}

/** 一團裡最外層的四頁都有的上面和下面。 */
export function tripLayout(page) {
  const { title, solo } = currentTrip.info;
  return {
    header: h(
      'header',
      { class: 'trip-header' },
      h(
        'button',
        { type: 'button', class: 'trip-name', 'aria-label': `${title}，換一團`, onclick: () => page.open('trips') },
        h('h1', {}, title),
        icon('down', 18)
      ),
      h(
        'button',
        { type: 'button', class: 'icon-button', 'aria-label': '設定', onclick: () => page.open('settings') },
        icon('settings')
      )
    ),
    bottom: h(
      'nav',
      { 'aria-label': '主要頁面' },
      TABS.filter(tab => !solo || !tab.isSharedOnly).map(tab => navigationButton(page, tab))
    )
  };
}
