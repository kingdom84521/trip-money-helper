const { userAgent, platform, maxTouchPoints } = navigator;

/** 新的 iPad 說自己是 Mac，但是有觸控。 */
const isIPad = platform === 'MacIntel' && maxTouchPoints > 1;

export const isIPhone = /iPhone|iPad|iPod/.test(userAgent) || isIPad;

/** 電腦的瀏覽器模擬成手機時，platform 還是電腦的。 */
export const isComputer =
  !isIPad && (/^(Win|Mac)/.test(platform) || /^Linux (x86_64|i\d86)$/.test(platform) || /CrOS/.test(userAgent));

/** 是不是從主畫面的圖示打開的。 */
export const isInstalled = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const vibrate = () => navigator.vibrate?.(30);
