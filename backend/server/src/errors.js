/** 可以直接給使用者看的錯誤。其他的錯誤只記在 Cloudflare，不會傳出去。 */
export class RequestError extends Error {
  /** googleStatus 是 Google 回的代碼，沒有就不用寫。 */
  constructor(message, status = 400, googleStatus = undefined) {
    super(message);
    this.status = status;
    this.googleStatus = googleStatus;
  }
}
