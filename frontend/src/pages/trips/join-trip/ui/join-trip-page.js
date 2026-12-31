import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h, vibrate } from '../../../../shared/lib/index.js';
import { actions, button, muted, note, pageHeader, textField } from '../../../../shared/ui/index.js';
import { Camera, canFilm } from '../lib/camera.js';

let camera = null;
let isDenied = !canFilm;

async function join(page) {
  let trip = null;
  const isDone = await page.run(async () => {
    trip = await api.trips.join(page.state.link);
  });
  if (isDone) openTrip(page, trip.id, { link: page.state.link });
}

async function onFound(page, text) {
  if (page.isBusy) return;
  if (!api.trips.parseLink(text)) {
    page.fail('這不是分享這一團的 QR code。');
    return;
  }
  vibrate();
  page.set({ link: text });
  await join(page);
}

function closeCamera() {
  camera?.close();
  camera = null;
}

async function openCamera(page) {
  if (camera || isDenied) return;
  camera = new Camera(text => onFound(page, text));
  const opening = camera;
  try {
    await opening.open();
  } catch {
    isDenied = true;
    camera = null;
  }
  if (!page.isShown || camera !== opening) opening.close(); // 問的時候已經離開了
  page.redraw();
}

/** 切到別的 app 就把相機關掉，回來再打開。 */
function onVisibilityChange(page) {
  if (!page.isShown) return;
  if (document.hidden) closeCamera();
  else openCamera(page);
}

function cameraView() {
  if (isDenied) return note('相機打不開。請到手機設定允許這個網站用相機，或是貼上網址。');
  if (!camera?.isOpen) return h('div', { class: 'film' });
  setTimeout(() => camera?.resume());
  return [h('div', { class: 'film' }, camera.video), muted('對準對方「分享這團」的 QR code。')];
}

export const joinTripPage = {
  name: 'join-trip',
  start: () => ({ link: '' }),
  onShow: page => {
    isDenied = !canFilm;
    openCamera(page);
    Object.assign(page, { listener: () => onVisibilityChange(page) });
    document.addEventListener('visibilitychange', page.listener);
  },
  onHide: page => {
    document.removeEventListener('visibilitychange', page.listener);
    closeCamera();
  },
  render: page => ({
    header: pageHeader(page, '加入別人的團'),
    main: [
      cameraView(),
      textField('或是貼上網址', {
        id: 'url',
        value: page.state.link,
        maxlength: '500',
        placeholder: 'https://',
        onType: link => page.type({ link })
      })
    ],
    footer: actions(button(page.isBusy ? '連接中' : '加入', () => join(page), { kind: 'go', disabled: page.isBusy }))
  })
};
