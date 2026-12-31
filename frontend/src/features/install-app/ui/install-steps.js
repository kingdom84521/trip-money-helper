import { h } from '../../../shared/lib/index.js';

/** iPhone 沒有安裝按鈕，要自己加到主畫面。 */
export const installSteps = () =>
  h(
    'ol',
    { class: 'steps' },
    h('li', {}, '用 Safari 打開這個網頁，按「分享」。'),
    h('li', {}, '選「加入主畫面」。'),
    h('li', {}, '從主畫面打開。')
  );
