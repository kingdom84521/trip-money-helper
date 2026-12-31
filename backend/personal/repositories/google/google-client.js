import { ApiError, ErrorKind } from '../../../common/api-error.js';

const UNAUTHORIZED = 401;
const NOT_FOUND = 404;

const kindOf = status =>
  ({ [UNAUTHORIZED]: ErrorKind.UNAUTHORIZED, [NOT_FOUND]: ErrorKind.NOT_FOUND })[status] || ErrorKind.UNAVAILABLE;

/** 帶著使用者的權限呼叫 Google 的 API。 */
export class GoogleClient {
  #fetch;
  #account;

  constructor(fetch, account) {
    this.#fetch = fetch;
    this.#account = account;
  }

  async json(url, { method = 'GET', body } = {}) {
    const response = await this.send(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body)
    });
    return response.json();
  }

  async send(url, { headers, ...options } = {}) {
    const response = await this.#request(url, {
      ...options,
      headers: { ...headers, Authorization: `Bearer ${this.#account.get().token}` }
    });
    if (response.ok) return response;
    const kind = kindOf(response.status);
    if (kind === ErrorKind.UNAUTHORIZED) this.#account.update({ until: 0 });
    throw new ApiError(kind, kind === ErrorKind.UNAUTHORIZED ? '要重新連接。' : 'Google 試算表暫時沒有回應，等一下會再試。');
  }

  async #request(url, options) {
    try {
      return await this.#fetch(url, options);
    } catch {
      throw new ApiError(ErrorKind.OFFLINE, '現在連不上，請看一下網路。');
    }
  }
}
