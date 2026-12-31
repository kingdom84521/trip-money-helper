import { api } from '../../../shared/api/index.js';

let currentId = '';

/** 現在打開的是哪一團。 */
export const currentTrip = {
  get id() {
    return currentId;
  },
  get isOpen() {
    return Boolean(currentId && api.trips.has(currentId));
  },
  /** 名稱、我是誰、是不是「只有我」。 */
  get info() {
    return api.trips.find(currentId);
  },
  /** 這一團現在的成員、幣別、類別和匯率。每次都是最新的。 */
  get context() {
    return api.trips.context(currentId);
  },
  get money() {
    return this.context.money;
  },
  select(id) {
    currentId = id;
  },
  /** 現在的網址。iPhone 主畫面的圖示用它知道是哪一團。 */
  get address() {
    if (!this.isOpen) return location.pathname;
    const { id, key, me, member, tag, solo } = this.info;
    if (solo) return `?s=${id}`;
    const person = member && tag ? `&p=${member}` : me && `&me=${this.context.members.indexOf(me)}`;
    return `?s=${id}&k=${encodeURIComponent(key)}${person}`;
  },
  /** 給別人加入用的網址，不包含我是誰。 */
  shareLink() {
    const { id, key } = this.info;
    return `${location.origin}${location.pathname}?s=${id}&k=${encodeURIComponent(key)}`;
  },
  /** 換手機用的網址，打開的人就是我。 */
  moveLink() {
    return `${this.shareLink()}&p=${this.info.member}`;
  }
};
