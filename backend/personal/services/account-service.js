import { ErrorKind } from '../../common/api-error.js';

const MS_PER_SECOND = 1000;
const USABLE_MS = 60_000;
const RENEW_MS = 300_000;

/** 連接使用者自己的 Google。允許一次就好，之後由後端換新的權限，不會再跳出視窗。 */
export class AccountService {
  #signIn;
  #grants;
  #account;
  #clock;
  #createId;

  constructor({ signIn, grants, account, clock, createId }) {
    this.#signIn = signIn;
    this.#grants = grants;
    this.#account = account;
    this.#clock = clock;
    this.#createId = createId;
  }

  get isConnected() {
    return this.#account.isConnected;
  }

  /** 還沒決定紀錄要存在哪裡，或是授權不能用了。 */
  get needsChoice() {
    return !this.isConnected && !this.#account.get().phoneOnly;
  }

  get email() {
    return (this.#account.get().email || '').trim().toLowerCase();
  }

  /** 先載好 Google 的程式，按下按鈕才會馬上跳出視窗。 */
  prepare() {
    if (!this.isConnected) this.#signIn.prepare().catch(() => {});
  }

  /** 紀錄只存在這支手機。 */
  keepOnPhone() {
    this.#account.update({ phoneOnly: true, on: false, token: '', until: 0 });
  }

  /** 確定有可以用的權限。還沒連接過的會跳出 Google，所以要在按下按鈕時馬上呼叫。 */
  async authorize() {
    if (!this.isConnected) await this.#connect();
    else if (this.#remaining() < USABLE_MS) await this.#renew();
  }

  /** 在背後換新的權限，不會打斷正在做的事。 */
  async renewIfExpiring() {
    if (this.isConnected && this.#remaining() < RENEW_MS) await this.#renew();
  }

  /** 剛從 Google 整頁回來：{ code, redirect, problem, address }，address 是離開之前的網址。不是就回傳 null。 */
  readReturn() {
    const { state, address } = this.#account.leaving() ?? {};
    const answer = this.#signIn.readReturn(state);
    if (!answer) return null;
    this.#account.saveLeaving(null);
    return { ...answer, address };
  }

  async accept({ code, redirect }) {
    const { grant, token, seconds } = await this.#grants.connect({ code, redirect });
    this.#account.update({ grant, phoneOnly: false });
    this.#keep({ token, seconds });
  }

  async #connect() {
    const { email } = this.#account.get();
    const granted = await this.#signIn.requestCode(email);
    if (granted) return this.accept(granted);
    const state = this.#createId();
    this.#account.saveLeaving({ state, address: this.#signIn.address });
    this.#signIn.leave({ state, email });
    return new Promise(() => {}); // 整頁要離開了
  }

  async #renew() {
    try {
      this.#keep(await this.#grants.renew(this.#account.get().grant));
    } catch (error) {
      if (error.kind === ErrorKind.UNAUTHORIZED) this.#account.update({ grant: '' });
      throw error;
    }
  }

  #keep({ token, seconds }) {
    this.#account.update({ token, until: this.#clock.now() + seconds * MS_PER_SECOND });
  }

  #remaining() {
    return (this.#account.get().until || 0) - this.#clock.now();
  }
}
