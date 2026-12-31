/** 把畫面上打的文字變成數字，看不懂就是 0。 */
export const toNumber = text => Number(String(text ?? '').replace(/[^\d.]/g, '')) || 0;

/** 邊打邊加逗號，小數最多兩位。 */
export function formatTyped(value) {
  const [whole, ...fraction] = String(value)
    .replace(/[^\d.]/g, '')
    .split('.');
  const grouped = whole ? Number(whole).toLocaleString('en-US') : fraction.length ? '0' : '';
  return grouped + (fraction.length ? '.' + fraction.join('').slice(0, 2) : '');
}

export const roundToCents = n => Math.round(n * 100) / 100;

export const sumBy = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
