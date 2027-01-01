import { RequestError } from '../errors.js';

const RECONNECT = '開團的人要重新連接 Google，才能繼續同步。';

/** 跟 Google 換權限。 */
export class SignIn {
  #env;
  #fetch;

  constructor(env, fetch) {
    this.#env = env;
    this.#fetch = fetch;
  }

  /** 剛按完允許時拿到的 code，換成可以一直用的授權。redirect 是從哪一頁回來的，彈出視窗的話是 postmessage。 */
  async exchange(code, redirect = 'postmessage') {
    const answer = await this.#token({ grant_type: 'authorization_code', code, redirect_uri: redirect });
    if (!answer.access_token || !answer.refresh_token) throw new RequestError('沒有連接成功，請再按一次。', 401);
    return { accessToken: answer.access_token, refreshToken: answer.refresh_token, seconds: answer.expires_in };
  }

  async refresh(refreshToken) {
    const answer = await this.#token({ grant_type: 'refresh_token', refresh_token: refreshToken });
    if (!answer.access_token) throw new RequestError(RECONNECT, 409);
    return { accessToken: answer.access_token, seconds: answer.expires_in };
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
}
