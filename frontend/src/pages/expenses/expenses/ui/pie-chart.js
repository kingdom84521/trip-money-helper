import { h, svg } from '../../../../shared/lib/index.js';

const SIZE = 240;
const CENTER = SIZE / 2;
const RADIUS = 116;
const LABEL_RADIUS = 80;
const LINE_HEIGHT = 17;
const WIDEST_FOR_NORMAL_TEXT = 2;
const MIN_PERCENT_WITH_LABEL = 7; // 太小的一塊放不下字，看下面的說明

const pointAt = (fraction, radius) => ({
  x: CENTER + radius * Math.sin(2 * Math.PI * fraction),
  y: CENTER - radius * Math.cos(2 * Math.PI * fraction)
});

/** 每一塊從哪裡到哪裡，用整個圓的幾分之幾。 */
function placeSlices(categories, total) {
  let end = 0;
  return categories.map(category => {
    const start = end;
    end += category.amount / total;
    return { ...category, start, end };
  });
}

function slicePath({ start, end }) {
  const from = pointAt(start, RADIUS);
  const to = pointAt(end, RADIUS);
  return `M${CENTER} ${CENTER}L${from.x} ${from.y}A${RADIUS} ${RADIUS} 0 ${end - start > 0.5 ? 1 : 0} 1 ${to.x} ${to.y}Z`;
}

/** 只有一類的時候是整個圓，用扇形畫不出來。 */
const shapeOf = slice =>
  slice.end - slice.start > 0.9999
    ? svg('circle', { cx: CENTER, cy: CENTER, r: RADIUS, fill: slice.color })
    : svg('path', { d: slicePath(slice), fill: slice.color, class: 'slice' });

function labelOf(slice, isWhole) {
  if (slice.percent < MIN_PERCENT_WITH_LABEL) return null;
  const { x, y } = isWhole ? { x: CENTER, y: CENTER } : pointAt((slice.start + slice.end) / 2, LABEL_RADIUS);
  const text = (content, dy, look) => svg('text', { x, y: y + dy, fill: slice.ink, class: look }, content);
  return [
    text(slice.name, -2, slice.name.length > WIDEST_FOR_NORMAL_TEXT ? 'long' : ''),
    text(`${slice.percent}%`, LINE_HEIGHT - 2, '')
  ];
}

/** 花在哪裡的圓餅圖。categories 是 [{ name, amount, percent, color, ink }]。 */
export function pieChart(categories, total) {
  const slices = placeSlices(categories, total);
  const label = `花在哪裡：${categories.map(({ name, percent }) => `${name} ${percent}%`).join('、')}`;
  return h(
    'div',
    { class: 'pie' },
    svg(
      'svg',
      { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-label': label },
      slices.map(shapeOf),
      slices.map(slice => labelOf(slice, slices.length === 1))
    )
  );
}
