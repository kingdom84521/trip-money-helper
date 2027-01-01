/** 可以直接給使用者看的錯誤。其他的錯誤只記在 Cloudflare，不會傳出去。 */
export class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
