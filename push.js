// 手機通知：允許、關掉、檢查現在的狀態。收到通知時的動作在 sw.js
const isIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fromHome = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);

// ask 可以問、on 已經打開、install 要先加到主畫面、blocked 被擋、none 不支援
async function checkPhone() {
  if (isIPhone && !fromHome) return 'install';
  const ready = await worker;
  if (!ready || !('PushManager' in window) || !('Notification' in window) || !data.pushKey) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'ask';
  return (await ready.pushManager.getSubscription()) ? 'on' : 'ask';
}

async function turnOnPhone() {
  const answer = await Notification.requestPermission(); // iPhone 規定要在按下按鈕時馬上問
  if (answer !== 'granted') {
    phone = await checkPhone();
    throw new Error('沒有允許通知，所以還收不到。');
  }
  await savePhone();
  phone = 'on';
}

// 把這支手機的代碼交給試算表那邊，並記成現在選的這個人
async function savePhone() {
  const ready = await worker;
  const applicationServerKey = Uint8Array.from(atob(data.pushKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let sub = await ready.pushManager.getSubscription();
  if (!sub) {
    try {
      sub = await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    } catch (e) {
      throw new Error('這支手機沒有辦法打開通知，請換一個瀏覽器再試。');
    }
  }
  await call('webSavePhone', me, sub.toJSON());
}

async function turnOffPhone() {
  const sub = await (await worker).pushManager.getSubscription();
  if (sub) {
    await call('webRemovePhone', sub.endpoint);
    await sub.unsubscribe();
  }
  phone = 'ask';
}

// 按下通知時要打開的網址，含通行碼，只存在這支手機
async function rememberUrl() {
  try { await (await caches.open('split-url')).put('last-url', new Response(location.href.split('#')[0])); } catch (e) { /* 存不了就打開首頁 */ }
}
