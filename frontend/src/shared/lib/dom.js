const PROPERTIES = ['value', 'checked', 'disabled', 'muted', 'srcObject'];
const SVG = 'http://www.w3.org/2000/svg';

function setProp(element, name, value) {
  if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
  else if (PROPERTIES.includes(name)) Object.assign(element, { [name]: value });
  else if (value === true) element.setAttribute(name, '');
  else if (value !== undefined && value !== null && value !== false) element.setAttribute(name, value);
}

/** 建立一個元素。沒有的內容（false、null、空字串）會跳過，陣列會攤平。文字一律當成文字，不會變成 HTML。 */
export function h(tag, props, ...children) {
  const element = document.createElement(tag);
  Object.entries(props || {}).forEach(([name, value]) => setProp(element, name, value));
  element.append(...present(children));
  return element;
}

export const present = nodes => nodes.flat(Infinity).filter(node => node || node === 0);

export function svg(tag, props, ...children) {
  const element = document.createElementNS(SVG, tag);
  Object.entries(props || {}).forEach(([name, value]) => element.setAttribute(name, value));
  element.append(...present(children));
  return element;
}

/** aria 的是或否要寫成文字。 */
export const flag = value => String(Boolean(value));
