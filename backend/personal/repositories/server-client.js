const TIMEOUT_MS = 45_000;

/** 連到放在 Cloudflare 的後端，見 backend/server。 */
export class ServerClient {
  #fetch;
  #url;

  constructor(fetch, url) {
    this.#fetch = fetch;
    this.#url = url;
  }

  /** 回傳 { value } 或 { error, status }。連不上就丟錯誤。 */
  async post(path, body, { timeout = TIMEOUT_MS } = {}) {
    const response = await this.#fetch(this.#url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 用純文字，瀏覽器才不會每次都先多問一次
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout)
    });
    return this.#read(response);
  }

  async get(path, { timeout = TIMEOUT_MS } = {}) {
    return this.#read(await this.#fetch(this.#url + path, { signal: AbortSignal.timeout(timeout) }));
  }

  async #read(response) {
    return { ...(await response.json()), status: response.status };
  }
}
