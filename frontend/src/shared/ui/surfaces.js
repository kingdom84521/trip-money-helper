import { h } from '../lib/index.js';
import { currencySwitch, numberInput } from './fields.js';
import { icon } from './icons.js';

/** 深藍色的卡片，放這一頁最重要的數字。 */
export const card = (...children) => h('section', { class: 'card' }, children);
export const box = (...children) => h('section', { class: 'box' }, children);
export const highlightBox = (...children) => h('section', { class: 'box ask' }, children);

export const note = text => h('p', { class: 'note' }, text);
export const muted = text => h('p', { class: 'muted' }, text);
export const heading = text => h('h2', {}, text);
export const tag = (text, { isHot = false } = {}) => h('span', { class: `tag${isHot ? ' hot' : ''}` }, text);

export const bigNumber = (amount, unit, size = '') => h('p', { class: `big ${size}` }, amount, h('small', {}, ` ${unit}`));

/** 卡片上的一個金額。choice 是用哪一種幣別看，沒有就不能換。 */
export const cardAmount = (money, { amount, currency }, choice) =>
  h(
    'div',
    { class: 'sum' },
    bigNumber(money.format(amount, currency), money.unitOf(currency)),
    choice && currencySwitch(money.names, { label: '用哪一個幣別看', ...choice })
  );

/** 卡片上可以打的金額。 */
export const cardInput = ({ label, value, money, currency, onType, onCurrency }) => [
  h('label', { for: 'amount', class: 'soft' }, label),
  h(
    'div',
    { class: 'sum' },
    numberInput({ id: 'amount', value, onType }),
    currencySwitch(money.names, { value: currency, onPick: onCurrency, label: '付的是哪一種錢' })
  )
];

/** 左邊是名稱和說明，右邊是數字或標籤。 */
export const line = (name, { sub, right, action } = {}) =>
  h(
    'div',
    { class: 'line' },
    h('span', { class: 'what' }, h('b', {}, name), sub && h('span', { class: 'muted' }, sub)),
    h('span', { class: 'end' }, right && h('b', {}, right), action)
  );

/** 清單上可以點的一列。before 是左邊的圖片，tags 在金額左邊。 */
export const row = (name, { sub, right, tags = [], before, onclick, press, look = '' }) =>
  h(
    'button',
    { type: 'button', class: `row ${look}`, onclick, ...press },
    before,
    h('span', { class: 'what' }, h('b', {}, name), sub && h('span', { class: 'muted' }, sub)),
    h('span', { class: 'end' }, tags, right && h('b', {}, right))
  );

/** 點了會進到下一層的一列。 */
export const deeperRow = (name, value, onclick) =>
  h(
    'button',
    { type: 'button', class: 'row deeper', onclick },
    h('b', {}, name),
    h('span', { class: 'end muted' }, value, icon('next', 18))
  );

export const actions = (...children) => h('footer', {}, children);

export const pageHeader = (page, title, { onBack = () => page.back(), canGoBack = true } = {}) =>
  h(
    'header',
    {},
    h('h1', {}, title),
    canGoBack && h('button', { type: 'button', class: 'button link', disabled: page.isBusy, onclick: onBack }, '返回')
  );

/** 標題右邊放一個小按鈕。 */
export const headingWith = (title, control) => h('div', { class: 'heading' }, heading(title), control);
