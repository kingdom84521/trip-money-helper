import { ApiError, ErrorKind } from '../../common/api-error.js';
import { groupKey } from './sync/file-keys.js';

const OLD_SCRIPT = /^AKfycb/;

/** 以前用 Apps Script 的團搬到新的後端。代號和通行碼不變，所以朋友的手機不用做任何事。 */
export class TripMoving {
  #deps;
  #isLater = new Set();

  /** deps 是 { accounts, account, grants, trips, ledger, picker, developer } */
  constructor(deps) {
    this.#deps = deps;
  }

  /** 只有開這一團的人要搬。那份試算表是這個專案的作者做的，所以看是不是 contributor。 */
  shouldAsk(tripId) {
    const { trips, developer } = this.#deps;
    const isOld = OLD_SCRIPT.test(tripId) && !trips.stateOf(tripId)?.locks;
    return isOld && developer.isContributor && !this.#isLater.has(tripId);
  }

  /** 先用原本的，下次打開 app 再問。 */
  putOff(tripId) {
    this.#isLater.add(tripId);
  }

  prepare() {
    this.#deps.picker.prepare().catch(() => {});
  }

  async move(tripId) {
    const { accounts, account, grants, trips, ledger, picker } = this.#deps;
    await accounts.authorize();
    const sheet = await picker.pickSpreadsheet(account.get().token);
    if (!sheet) throw new ApiError(ErrorKind.REJECTED, '沒有選試算表，所以還沒有換。');
    const { id, key } = trips.find(tripId);
    const { owner } = await grants.moveGroup({ grant: account.get().grant, sheet, id, key });
    trips.update({ ...trips.find(tripId), owner });
    account.update(({ files }) => ({ files: { ...files, [groupKey({ id })]: sheet } }));
    await ledger.follow(tripId);
  }
}
