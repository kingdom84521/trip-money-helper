const TIMEOUT_MS = 4000;

/** 問後端還有沒有位子，見 backend/server/src/seats.js。 */
export class SeatGateway {
  #fetch;
  #url;

  constructor(fetch, serverUrl) {
    this.#fetch = fetch;
    this.#url = serverUrl && `${serverUrl}/seats`;
  }

  /** 沒有設定後端的話就不用問。 */
  get isUsed() {
    return Boolean(this.#url);
  }

  /** 回傳 { isAllowed, isCrowded }。問不到就丟錯誤。 */
  async take(id, isInside) {
    const response = await this.#fetch(this.#url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 用純文字，瀏覽器才不會每次都先多問一次
      body: JSON.stringify({ id, isInside }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error('後端沒有回答');
    return (await response.json()).value;
  }
}
