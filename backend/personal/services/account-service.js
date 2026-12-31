const MS_PER_SECOND = 1000;
const USABLE_MS = 60_000;
const RENEW_MS = 300_000;

/** 連接使用者自己的 Google。 */
export class AccountService {
  #signIn;
  #account;
  #clock;
  #createId;

  constructor({ signIn, account, clock, createId }) {
    this.#signIn = signIn;
    this.#account = account;
    this.#clock = clock;
    this.#createId = createId;
  }

  get isConnected() {
    return this.#account.isConnected;
  }

  get email() {
    return (this.#account.get().email || '').trim().toLowerCase();
  }

  get isExpiring() {
    return this.isConnected && this.#remaining() < RENEW_MS;
  }

  prepare() {
    this.#signIn.prepare().catch(() => {});
  }

  /** 有權限而且還沒過期，不然就問 Google。要在按下按鈕時呼叫。 */
  async authorize() {
    if (this.#account.get().token && this.#remaining() > USABLE_MS) return;
    await this.renew();
  }

  async renew() {
    const granted = await this.#signIn.requestToken(this.#account.get().email);
    if (granted) this.#keep(granted);
    else await this.#leave();
  }

  /** 剛從 Google 整頁回來就收下權限。不是就回傳 false。 */
  finishRedirect() {
    const granted = this.#signIn.readReturn(this.#account.takeOAuthState());
    if (granted) this.#keep(granted);
    return Boolean(granted);
  }

  #leave() {
    const state = this.#createId();
    this.#account.saveOAuthState(state);
    this.#signIn.leave(state);
    return new Promise(() => {}); // 整頁要離開了
  }

  #keep({ token, seconds }) {
    this.#account.update({ token, until: this.#clock.now() + seconds * MS_PER_SECOND });
  }

  #remaining() {
    return (this.#account.get().until || 0) - this.#clock.now();
  }
}
