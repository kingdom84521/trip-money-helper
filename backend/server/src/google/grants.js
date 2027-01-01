import { fromBase64, toBase64 } from '../bytes.js';
import { RequestError } from '../errors.js';

/** 使用者的 Google 授權加密之後放在他自己的手機，只有這個後端解得開。這裡把它換成短時間的權限。 */
export class Grants {
  #signIn;
  #vault;

  constructor({ signIn, vault }) {
    this.#signIn = signIn;
    this.#vault = vault;
  }

  async connect(code, redirect) {
    const { accessToken, refreshToken, seconds } = await this.#signIn.exchange(code, redirect);
    const { iv, data } = await this.#vault.lock(refreshToken);
    return { token: accessToken, seconds, grant: `${toBase64(iv)}.${toBase64(data)}` };
  }

  async renew(grant) {
    const { accessToken, seconds } = await this.#signIn.refresh(await this.open(grant));
    return { token: accessToken, seconds };
  }

  async open(grant) {
    const [iv, data] = String(grant).split('.').map(fromBase64);
    try {
      return await this.#vault.unlock({ iv, data });
    } catch {
      throw new RequestError('要重新連接 Google。', 409);
    }
  }
}
