import qrcode from 'qrcode-generator';
import { h, svg } from '../lib/index.js';

const MARGIN = 4;
const AUTO_SIZE = 0;

/** QR code 直接在手機上產生。網址裡有通行碼，不會傳到別的地方。 */
export function qrCode(text, label) {
  const code = qrcode(AUTO_SIZE, 'M');
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  const cells = Array.from({ length: count * count }, (_, index) => ({ x: index % count, y: Math.floor(index / count) }));
  const path = cells
    .filter(({ x, y }) => code.isDark(y, x))
    .map(({ x, y }) => `M${x + MARGIN} ${y + MARGIN}h1v1h-1z`)
    .join('');
  const size = count + MARGIN * 2;
  return h(
    'div',
    { class: 'qr' },
    svg(
      'svg',
      { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges' },
      svg('path', { d: path })
    )
  );
}
