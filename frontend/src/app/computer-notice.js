import { APP_NAME } from '../shared/config/index.js';
import { h } from '../shared/lib/index.js';
import { muted, qrCode } from '../shared/ui/index.js';

/** 電腦打開的時候，整個 app 只有這一頁。QR code 是現在的網址，所以加入的連結也帶得過去。 */
export const computerNotice = () =>
  h(
    'main',
    { class: 'computer' },
    h('h1', {}, '請用手機打開'),
    h('p', {}, `${APP_NAME}只能在手機上用。用手機的相機掃這個 QR code：`),
    qrCode(location.href, '這個網站的 QR code'),
    muted('打開之後可以加到主畫面，跟一般的 app 一樣。')
  );
