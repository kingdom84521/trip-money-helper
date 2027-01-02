import { nextStep } from '../../../../features/first-steps/index.js';
import { api } from '../../../../shared/api/index.js';
import { APP_NAME } from '../../../../shared/config/index.js';
import { canLocate, h, locateOnce, waitAtMost } from '../../../../shared/lib/index.js';
import { actions, box, button, line, muted, pageHeader } from '../../../../shared/ui/index.js';

const canAskNotice = () => 'Notification' in window && Notification.permission === 'default';
const PATIENCE_MS = 5000;
const canFilm = Boolean(navigator.mediaDevices?.getUserMedia);

/** 不允許也沒關係，之後要用到時還會再問。瀏覽器可能把詢問收起來，所以每一個都不會一直等。 */
async function askPermissions() {
  if (canAskNotice()) await waitAtMost(PATIENCE_MS, askNotice()); // 一定要在剛按下按鈕時問，所以排第一個
  if (canFilm) await waitAtMost(PATIENCE_MS, askCamera());
  await waitAtMost(PATIENCE_MS, locateOnce());
  api.preferences.markIntroduced();
}

const askNotice = () => Notification.requestPermission().catch(() => {});

async function askCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    stream.getTracks().forEach(track => track.stop());
  } catch {
    /* 不允許的話，加入別人的團時可以貼網址 */
  }
}

/** 第一次打開：先說明手機會問哪些權限。 */
export const helloPage = {
  name: 'hello',
  render: page => ({
    header: pageHeader(page, `歡迎使用${APP_NAME}`, { canGoBack: false }),
    main: [
      h('p', {}, '接下來手機會問你要不要允許：'),
      box(
        canAskNotice() && line('通知', { sub: '有人給你錢的時候告訴你。' }),
        canFilm && line('相機', { sub: '掃 QR code 加入別人的團。' }),
        canLocate && line('位置', { sub: '記帳的時候，自動填是在哪裡花的。' })
      ),
      muted('不允許也可以用，之後要用到時還能再打開。')
    ],
    footer: actions(
      button('繼續', async () => (await page.run(askPermissions)) && nextStep(page), { kind: 'go', disabled: page.isBusy })
    )
  })
};
