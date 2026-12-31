import { requireValid } from './validation.js';

const NO_NAME = '請填你的名字。';

/** 我是這一團的誰：加入、認領、改名字、換手機。 */
export class MemberController {
  #members;

  constructor({ members }) {
    this.#members = members;
  }

  /** 那趟旅行的程式還沒更新的話，只能從名單選。 */
  canJoinByName(tripId) {
    return this.#members.canJoinByName(tripId);
  }

  unclaimed(tripId) {
    return this.#members.unclaimed(tripId);
  }

  canRename(tripId) {
    return this.#members.canRename(tripId);
  }

  choose(tripId, name) {
    return this.#members.choose(tripId, name);
  }

  async join(tripId, name) {
    requireValid(!name.trim() && NO_NAME);
    return this.#members.join(tripId, { name });
  }

  /** 認領名單上的人。 */
  claim(tripId, tag) {
    return this.#members.join(tripId, { tag });
  }

  identify(tripId, member) {
    return this.#members.identify(tripId, member);
  }

  adopt(tripId, person) {
    return this.#members.adopt(tripId, person);
  }

  async rename(tripId, name) {
    requireValid(!name.trim() && NO_NAME);
    return this.#members.rename(tripId, name);
  }
}
