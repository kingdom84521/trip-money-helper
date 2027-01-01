import { connectBox } from '../../../../features/connect-google/index.js';
import { nextStep } from '../../../../features/first-steps/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, heading, muted, pageHeader } from '../../../../shared/ui/index.js';

function keepOnPhone(page) {
  api.account.keepOnPhone();
  nextStep(page);
}

/** 進 app 的第二步：紀錄要存在哪裡。之後都不會再問。 */
export const storagePage = {
  name: 'storage',
  onShow: () => api.account.prepare(),
  render: page => ({
    header: pageHeader(page, '紀錄要存在哪裡？', { canGoBack: false }),
    main: [
      connectBox(page, {
        title: '存在我的 Google',
        text: '換手機也不會不見，還可以找朋友一起記帳。只會碰這個 app 建立的檔案。',
        onConnected: () => nextStep(page)
      }),
      box(
        heading('只存在這支手機'),
        h('p', {}, '可以自己記帳，也可以加入別人的團，但是不能找朋友一起。換手機，紀錄就會不見。'),
        button('只存在手機', () => keepOnPhone(page), { disabled: page.isBusy })
      ),
      muted('允許一次就好，之後開團、找朋友都不會再問。')
    ]
  })
};
