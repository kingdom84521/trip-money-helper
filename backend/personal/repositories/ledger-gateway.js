import { ApiError, ErrorKind } from '../../common/api-error.js';

const TIMEOUT_MS = 45_000;
const READ = 'webLoad';
const OFFLINE_READ = '現在連不上，請看一下網路。';
const OFFLINE_WRITE = '沒有存到，網路可能不穩。你填的內容還在，請再按一次，不會重複記。';
const BROKEN = '試算表那邊出錯了，請再按一次，不會重複記。';

const isForPeople = message => /[\u4e00-\u9fff]/.test(message);

/** 一起的團的後端：那趟旅行試算表的 Apps Script，見 backend/ledger。 */
export class LedgerGateway {
  #fetch;

  constructor(fetch) {
    this.#fetch = fetch;
  }

  /** 回傳 { value, state }。state 是整團最新的資料，每次寫入都會一起送回來。 */
  async call(trip, name, ...args) {
    const result = await this.#post(trip, { key: trip.key, name, args });
    if (result.error && isForPeople(result.error)) throw new ApiError(ErrorKind.REJECTED, result.error);
    if (result.error) throw new ApiError(ErrorKind.UNAVAILABLE, BROKEN); // 不是我們寫的訊息，可能已經做了才出錯
    const { value } = result;
    return { value, state: name === READ ? value : value.state };
  }

  async #post(trip, body) {
    try {
      const response = await this.#fetch(`https://script.google.com/macros/s/${trip.id}/exec`, {
        method: 'POST',
        // 內容型態用純文字，瀏覽器才不會先送一次 Apps Script 不會回答的詢問
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      return await response.json();
    } catch {
      throw new ApiError(ErrorKind.OFFLINE, body.name === READ ? OFFLINE_READ : OFFLINE_WRITE);
    }
  }
}
