// 第一次打開時先說明會用到哪些權限，以及用相機掃 QR code 加入別人的團。
// 手機瀏覽器自己會認 QR code 的就用它的，不會的（iPhone）才載入 vendor/jsqr.js。畫面只在手機上看，不會存也不會傳出去。
const canFilm = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const askable = () => 'Notification' in window && Notification.permission === 'default';
const introduced = () => store.get('split_hello') === '1';
let film = null,
  filmState = ''; // 正在看的 { video, stream }；'' 還沒開、'on' 開著、'off' 沒有允許或沒有相機

// ----- 第一次打開 -----
function helloView() {
  const why = (name, text) => h('div', { class: 'line' }, h('div', {}, h('b', {}, name), h('div', { class: 'muted' }, text)));
  return [
    h('header', {}, h('h1', {}, '歡迎使用旅遊錢錢助手')),
    h(
      'main',
      {},
      h('p', {}, '接下來手機會問你要不要允許：'),
      h(
        'section',
        { class: 'box' },
        askable() && why('通知', '有人給你錢的時候告訴你。'),
        canFilm && why('相機', '掃 QR code 加入別人的團。')
      ),
      h('p', { class: 'note' }, '不允許也可以用，之後要用到時還能再打開。')
    ),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => send(askAll) }, '繼續'))
  ];
}
async function askAll() {
  if (askable()) await Notification.requestPermission().catch(() => {}); // 通知一定要在剛按下按鈕時問，所以排第一個
  if (canFilm)
    await navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(stop => stop.getTracks().forEach(t => t.stop()))
      .catch(() => {});
  store.set('split_hello', '1');
  view = 'groups';
}

// ----- 加入別人的團 -----
function closeCamera() {
  if (film) film.stream.getTracks().forEach(t => t.stop());
  film = null;
  filmState = '';
}
async function openCamera() {
  if (film || filmState === 'wait') return;
  filmState = canFilm ? 'wait' : 'off';
  if (canFilm)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
        video = h('video', { playsinline: '', 'aria-label': '相機畫面' });
      if (view !== 'join') {
        stream.getTracks().forEach(t => t.stop());
        filmState = '';
        return;
      }
      video.muted = true;
      video.srcObject = stream;
      film = { video, stream };
      filmState = 'on';
      video.play().catch(() => {});
      scan(film);
    } catch (e) {
      filmState = 'off';
    }
  if (view === 'join') draw(true);
}
async function reader() {
  if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
    const eye = new BarcodeDetector({ formats: ['qr_code'] });
    return async video => ((await eye.detect(video))[0] || {}).rawValue;
  }
  if (!window.jsQR)
    await new Promise((ok, no) => document.head.append(h('script', { src: 'vendor/jsqr.js', onload: ok, onerror: no })));
  const canvas = h('canvas'),
    pen = canvas.getContext('2d', { willReadFrequently: true });
  return async video => {
    const small = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * small);
    canvas.height = Math.round(video.videoHeight * small);
    pen.drawImage(video, 0, 0, canvas.width, canvas.height);
    return (jsQR(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) || {}).data;
  };
}
async function scan(now) {
  let read,
    last = '';
  try {
    read = await reader();
  } catch (e) {
    return;
  } // 還是可以貼網址
  while (film === now) {
    const text = now.video.videoWidth && !busy ? await read(now.video).catch(() => '') : '';
    if (film === now && text && text !== last) {
      last = text;
      let query = '';
      try {
        query = new URL(text).search;
      } catch (e) {
        /* 不是網址 */
      }
      if (readTrip(query)) {
        joining = text;
        if (navigator.vibrate) navigator.vibrate(30);
        await linkShared(false);
      } else {
        error = '這不是分享這一團的 QR code。';
        draw(true);
      }
    }
    await new Promise(ok => setTimeout(ok, 200));
  }
}
// 離開這一頁，或是切到別的 app，就把相機關掉
document.addEventListener('visibilitychange', () => {
  if (document.hidden) closeCamera();
  else if (view === 'join') {
    filmState = '';
    draw(true);
  }
});
addEventListener('pagehide', closeCamera);

function joinView() {
  const input = h('input', { id: 'url', class: 'text', autocomplete: 'off', placeholder: 'https://', value: joining });
  input.addEventListener('input', () => {
    joining = input.value;
  });
  if (!filmState && introduced()) openCamera(); // 說明過了就直接開
  const start = h(
    'button',
    {
      type: 'button',
      class: 'small wide',
      onclick: () => {
        store.set('split_hello', '1');
        openCamera();
      }
    },
    '打開相機掃 QR code'
  );
  if (film) setTimeout(() => film && film.video.play().catch(() => {}), 0); // 重畫會讓影片停住
  return [
    h('header', {}, h('h1', {}, '加入別人的團'), backLink()),
    h(
      'main',
      {},
      film
        ? h('div', { class: 'film' }, film.video)
        : filmState === 'off'
          ? h('p', { class: 'note' }, '相機打不開。請到手機設定允許這個網站用相機，或是貼上網址。')
          : filmState
            ? h('div', { class: 'film' })
            : start,
      film && h('p', { class: 'note' }, '對準對方「分享這團」的 QR code。'),
      errorBox(),
      h('div', { class: 'field' }, h('label', { for: 'url' }, '或是貼上網址'), input)
    ),
    h(
      'footer',
      {},
      h(
        'button',
        { type: 'button', class: 'go half', disabled: busy, onclick: () => linkShared(false) },
        busy ? '連接中' : '加入'
      )
    )
  ];
}
