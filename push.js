// 安裝到主畫面，以及手機通知：允許、關掉、檢查現在的狀態。收到通知時的動作在 sw.js
const isIPhone =
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fromHome = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // 讓網站在網路不好時也打得開

// iPhone 主畫面上的網站跟 Safari 不共用資料，所以要用現在的網址打開，才知道是哪一團（那一份 manifest 沒有寫 start_url）。加入過之後，打開會先到「我的團」。
// 其他手機和電腦會共用資料，打開時到「我的團」，長按圖示也有捷徑
if (!isIPhone) document.querySelector('link[rel=manifest]').href = 'manifest.webmanifest';
let installer = null; // 瀏覽器說可以安裝時才有
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installer = e;
  if (['groups', 'mine'].includes(view) && !busy) draw(true);
});
addEventListener('appinstalled', () => {
  installer = null;
  if (['groups', 'mine'].includes(view) && !busy) draw(true);
});
async function install() {
  const asked = installer;
  installer = null;
  asked.prompt();
  await asked.userChoice;
  draw(true);
}
const installButton = () => installer && h('button', { type: 'button', class: 'small wide', onclick: install }, '安裝到主畫面');

// 每一趟旅行用自己的金鑰送通知，一個登記只能配一把金鑰，所以每一趟各登記一次
let workers = {};
function tripWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  const id = trip.id;
  if (!workers[id]) {
    workers[id] = navigator.serviceWorker
      .register('sw.js', { scope: './trip/' + id + '/' })
      .then(async found => {
        const starting = found.installing || found.waiting;
        if (!found.active && starting)
          await new Promise(ok =>
            starting.addEventListener('statechange', () => {
              if (starting.state === 'activated') ok();
            })
          );
        return found;
      })
      .catch(() => null);
  }
  return workers[id];
}

// ask 可以問、on 已經打開、install 要先加到主畫面、blocked 被擋、none 不支援
async function checkPhone() {
  if (isIPhone && !fromHome) return 'install';
  const ready = await tripWorker();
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
  const ready = await tripWorker();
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
  const sub = await (await tripWorker()).pushManager.getSubscription();
  if (sub) {
    await call('webRemovePhone', sub.endpoint);
    await sub.unsubscribe();
  }
  phone = 'ask';
}

// 記下這趟旅行的網址，按下通知時要打開。含通行碼，只存在這支手機
async function rememberUrl() {
  try {
    await (
      await caches.open('split-url')
    ).put(new URL('./trip/' + trip.id + '/', location.href).href, new Response(location.href.split('#')[0]));
  } catch (e) {
    /* 存不了就打開首頁 */
  }
}
