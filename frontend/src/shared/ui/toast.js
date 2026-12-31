import { h } from '../lib/index.js';

const MESSAGE_MS = 3000;
const UNDO_MS = 6000;
let timer = 0;

export function hideToast() {
  clearTimeout(timer);
  document.querySelector('.toast')?.remove();
}

/** 在畫面下面說一句話，幾秒後不見。undo 是「復原」要做的事。 */
export function showToast(text, { undo } = {}) {
  hideToast();
  const control =
    undo &&
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          hideToast();
          undo();
        }
      },
      '復原'
    );
  document.body.append(h('div', { class: 'toast', role: 'status' }, h('span', {}, text), control));
  timer = setTimeout(hideToast, undo ? UNDO_MS : MESSAGE_MS);
}
