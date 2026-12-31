import { PROXY_CATEGORY } from '../../../../shared/api/index.js';

const LIGHT = '#fff';
const DARK = '#16233a';

/** 顏色跟著類別走，不跟著排名走。ink 是寫在上面的字。色弱也分得出來，而且每一塊都有寫字。 */
const COLORS = {
  餐飲: { color: '#2a6fbb', ink: LIGHT },
  交通: { color: '#e0a100', ink: DARK },
  門票活動: { color: '#0f8a7a', ink: LIGHT },
  購物: { color: '#7a4fb0', ink: LIGHT },
  [PROXY_CATEGORY]: { color: '#e8743f', ink: DARK }
};
const OTHER = { name: '其他', color: '#66748a', ink: LIGHT };

/** 沒有自己顏色的類別合成「其他」，放在代購前面。 */
export function colorCategories(categories) {
  const own = categories.filter(({ name }) => COLORS[name] && name !== PROXY_CATEGORY);
  const proxy = categories.filter(({ name }) => name === PROXY_CATEGORY);
  const rest = categories.filter(({ name }) => !COLORS[name]);
  const sum = key => rest.reduce((total, category) => total + category[key], 0);
  const other = rest.length
    ? [{ ...OTHER, amount: sum('amount'), percent: sum('percent'), names: rest.map(({ name }) => name) }]
    : [];
  const paint = category => ({ ...category, ...COLORS[category.name] });
  return [...own.map(paint), ...other, ...proxy.map(paint)];
}
