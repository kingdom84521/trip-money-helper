import { formatTyped } from '../api/index.js';
import { flag, h } from '../lib/index.js';

export const field = (label, ...children) =>
  h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', {}, label), children);

export const labelled = (id, label, control) => h('div', { class: 'field' }, h('label', { for: id }, label), control);

export const textInput = ({ id, value, onType, ...props }) =>
  h('input', {
    id,
    class: 'text',
    maxlength: '40',
    autocomplete: 'off',
    value,
    oninput: event => onType(event.target.value),
    ...props
  });

export const textField = (label, { id, ...props }) => labelled(id, label, textInput({ id, ...props }));

export function select({ id, value, options, onPick, disabled }) {
  const element = h(
    'select',
    { id, class: 'text', disabled, onchange: event => onPick(event.target.value) },
    options.map(option => h('option', { value: option.key }, option.label))
  );
  element.value = value;
  return element;
}

export const selectField = (label, props) => labelled(props.id, label, select(props));

/** 一邊打一邊加逗號。游標不在最後面的時候先不動，離開輸入框再整理。 */
export const numberInput = ({ value, onType, ...props }) =>
  h('input', {
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '0',
    value,
    oninput: ({ target }) => {
      if (target.selectionStart === target.value.length) Object.assign(target, { value: formatTyped(target.value) });
      onType(target.value);
    },
    onblur: ({ target }) => {
      const tidied = formatTyped(target.value);
      if (tidied === target.value) return;
      Object.assign(target, { value: tidied });
      onType(tidied);
    },
    ...props
  });

/** 選幣別。只有一種幣別的團就不用選。 */
export const currencySwitch = (names, { value, onPick, label, isLight = false }) =>
  names.length > 1 &&
  h(
    'div',
    { class: `coin${isLight ? ' light' : ''}`, role: 'group', 'aria-label': label },
    names.map(name =>
      h('button', { type: 'button', 'aria-pressed': flag(name === value), onclick: () => name !== value && onPick(name) }, name)
    )
  );

/** 表單裡的金額，旁邊選幣別。 */
export const amountField = ({ label, value, money, currency, onType, onCurrency, ...props }) =>
  h(
    'div',
    { class: 'amount-field' },
    numberInput({ class: 'text', 'aria-label': label, value, onType, ...props }),
    currencySwitch(money.names, { value: currency, onPick: onCurrency, label: `${label}的幣別`, isLight: true }) ||
      money.unitOf(currency)
  );

export const dateField = ({ value, max, onChange, id = 'date' }) =>
  labelled(
    id,
    '哪一天',
    h('input', { id, class: 'text', type: 'date', value, max: max || undefined, onchange: event => onChange(event.target.value) })
  );
