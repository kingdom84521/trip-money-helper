import { flag, h } from '../lib/index.js';

/**
 * 按鈕。kind：go 是這一頁最主要的動作，frame 是白底有框，solid 是深藍底，white 和 outline 是放在深藍卡片上的，
 * back 是旁邊次要的動作，choice 是整排的選項，link 是純文字，danger 是刪除。
 */
export const button = (text, onclick, { kind = 'frame', ...props } = {}) =>
  h('button', { type: 'button', class: `button ${kind}`, onclick, ...props }, text);

export const linkButton = (text, href, props) =>
  h('a', { class: 'button frame', href, target: '_blank', rel: 'noopener', ...props }, text);

/** 按兩次才會做的事，第一次按完文字會變。 */
export function confirmButton(page, { text, confirm, onConfirm }) {
  const { isConfirming } = page.state;
  return button(isConfirming ? confirm : text, () => (isConfirming ? onConfirm() : page.set({ isConfirming: true })), {
    kind: 'danger',
    disabled: page.isBusy
  });
}

/** 一排選項，選一個或多個。value 可以是陣列。 */
export const chips = (options, { value, onPick, columns, isStrong = false }) =>
  h(
    'div',
    { class: 'chips', style: `--columns:${columns}` },
    options.map(option => {
      const { key, label } = typeof option === 'string' ? { key: option, label: option } : option;
      const isPicked = Array.isArray(value) ? value.includes(key) : value === key;
      return h(
        'button',
        { type: 'button', class: `chip${isStrong ? ' strong' : ''}`, 'aria-pressed': flag(isPicked), onclick: () => onPick(key) },
        label
      );
    })
  );

const TIGHTEST = 5;
/** 名字一排放幾個。 */
export const columnsForNames = names => Math.min(TIGHTEST, Math.max(names.length, 2));

/** 同一頁裡的分頁。 */
export const tabs = (options, { value, onPick }) =>
  h(
    'div',
    { class: 'tabs', role: 'tablist' },
    options.map(({ key, label }) =>
      h(
        'button',
        { type: 'button', role: 'tab', 'aria-selected': flag(key === value), onclick: () => key !== value && onPick(key) },
        label
      )
    )
  );

export const switchRow = (label, { checked, onChange, disabled }) =>
  h(
    'label',
    { class: 'switch' },
    h('b', {}, label),
    h('input', {
      type: 'checkbox',
      role: 'switch',
      checked: Boolean(checked),
      disabled: Boolean(disabled),
      onchange: event => onChange(event.target.checked)
    })
  );

export const checkbox = (label, { checked, onChange, disabled }) =>
  h(
    'label',
    { class: `check${disabled ? ' off' : ''}` },
    h('input', {
      type: 'checkbox',
      checked: Boolean(checked),
      disabled: Boolean(disabled),
      onchange: event => onChange(event.target.checked)
    }),
    label
  );
