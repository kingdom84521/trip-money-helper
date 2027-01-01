import { h } from '../shared/lib/index.js';
import { muted } from '../shared/ui/index.js';

/** 人數到上限的時候，整個 app 只有這一頁。 */
export const fullNotice = () =>
  h('main', { class: 'notice' }, h('h1', {}, '現在使用的人太多'), h('p', {}, '請晚一點再打開。'), muted('有空位會自動進去。'));
