const DURATION_MS = 320;
const EASING = 'cubic-bezier(.2,.8,.2,1)';

const boxes = () =>
  new Map(
    [...document.querySelectorAll('[data-move]')].map(element => [
      element.dataset.move,
      { element, box: element.getBoundingClientRect() }
    ])
  );

/** 重畫之後，標了 data-move 的東西從原本的位置和大小移到新的位置。 */
export function animateMoves(redraw) {
  const before = boxes();
  redraw();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  boxes().forEach(({ element, box }, name) => {
    const old = before.get(name)?.box;
    if (!old || (Math.abs(old.top - box.top) < 1 && Math.abs(old.width - box.width) < 1)) return;
    element.style.transformOrigin = '0 0';
    const from = `translate(${old.left - box.left}px,${old.top - box.top}px) scale(${old.width / box.width},${old.height / box.height})`;
    element.animate([{ transform: from }, { transform: 'none' }], { duration: DURATION_MS, easing: EASING });
  });
}
