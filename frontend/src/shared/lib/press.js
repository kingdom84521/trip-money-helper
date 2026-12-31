import { vibrate } from './platform.js';

const HOLD_MS = 500;
const SLOP = 10; // 手指移動超過這麼多就是在捲動
let isHeld = false;

/** 長按之後放開時多出來的那一下點擊不算。 */
addEventListener(
  'pointerdown',
  () => {
    isHeld = false;
  },
  true
);
addEventListener(
  'click',
  event => {
    if (!isHeld) return;
    isHeld = false;
    event.stopPropagation();
    event.preventDefault();
  },
  true
);

/** 按一下打開，長按做另一件事。回傳要放在按鈕上的 props。 */
export function pressable({ onPress, onHold }) {
  let timer = 0;
  let start = null;
  let pressed = null;
  const stop = () => {
    clearTimeout(timer);
    pressed?.classList.remove('pressing');
  };
  const hold = () => {
    isHeld = true;
    stop();
    vibrate();
    onHold();
  };
  return {
    onclick: onPress,
    onpointerup: stop,
    onpointercancel: stop,
    onpointerleave: stop,
    oncontextmenu: event => event.preventDefault(),
    onpointermove: event => {
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP) stop();
    },
    onpointerdown: event => {
      if (event.button) return;
      stop();
      start = { x: event.clientX, y: event.clientY };
      pressed = event.currentTarget;
      pressed.classList.add('pressing');
      timer = setTimeout(hold, HOLD_MS);
    }
  };
}
