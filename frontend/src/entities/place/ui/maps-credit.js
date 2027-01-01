import { h } from '../../../shared/lib/index.js';

/** 用了 Google 地圖的位置就要標出來，名稱不能翻譯。 */
export const mapsCredit = () => h('span', { class: 'maps-credit', translate: 'no' }, 'Google Maps');
