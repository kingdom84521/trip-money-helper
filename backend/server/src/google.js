import { RequestError } from './errors.js';

const RECONNECT = '開團的人要重新連接 Google，才能繼續同步。';

/** 用開團的人給的授權讀寫他的試算表。 */
export class Google {
  #env;
  #fetch;

  constructor(env, fetch = globalThis.fetch.bind(globalThis)) {
    this.#env = env;
    this.#fetch = fetch;
  }

  /** 開團的人剛允許時拿到的 code，換成可以一直用的授權。 */
  async exchange(code) {
    const answer = await this.#token({ grant_type: 'authorization_code', code, redirect_uri: 'postmessage' });
    if (!answer.access_token) throw new RequestError('沒有連接成功，請再按一次。', 401);
    return { accessToken: answer.access_token, refreshToken: answer.refresh_token, seconds: answer.expires_in };
  }

  async refresh(refreshToken) {
    const answer = await this.#token({ grant_type: 'refresh_token', refresh_token: refreshToken });
    if (!answer.access_token) throw new RequestError(RECONNECT, 409);
    return { accessToken: answer.access_token, seconds: answer.expires_in };
  }

  async createSheet(accessToken, title, tab) {
    const body = { properties: { title }, sheets: [{ properties: { title: tab } }] };
    return (await this.#sheets(accessToken, '', body)).spreadsheetId;
  }

  async readColumn(accessToken, id, tab) {
    const { values = [] } = await this.#sheets(accessToken, `/${id}/values/${encodeURIComponent(`${tab}!A:A`)}`);
    return values.flat();
  }

  async append(accessToken, id, tab, row) {
    const range = encodeURIComponent(`${tab}!A:A`);
    await this.#sheets(accessToken, `/${id}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      values: [row]
    });
  }

  async #token(fields) {
    const { GOOGLE_CLIENT_ID: client_id, GOOGLE_CLIENT_SECRET: client_secret, TOKEN_URL } = this.#env;
    const response = await this.#fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({ client_id, client_secret, ...fields })
    });
    const answer = await response.json();
    if (!response.ok) console.error('token', response.status, answer.error, answer.error_description);
    return answer;
  }

  async #sheets(accessToken, path, body) {
    const response = await this.#fetch(this.#env.SHEETS_URL + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body)
    });
    if (response.ok) return response.json();
    console.error('sheets', response.status, await response.text());
    throw new RequestError('現在存不進試算表，請再試一次。', 502);
  }
}
