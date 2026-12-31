import { isInstalled, isIPhone } from '../../../shared/lib/index.js';

let promptEvent = null; // 瀏覽器說可以安裝時才有

/** 開始聽瀏覽器什麼時候可以安裝。onChange 在可以不可以變了的時候呼叫。 */
export function watchInstall(onChange) {
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    onChange();
  });
  addEventListener('appinstalled', () => {
    promptEvent = null;
    onChange();
  });
}

export const canInstall = () => Boolean(promptEvent);
export const mustInstallByHand = () => isIPhone && !isInstalled;

export async function install() {
  const event = promptEvent;
  promptEvent = null;
  await event.prompt();
  await event.userChoice;
}
