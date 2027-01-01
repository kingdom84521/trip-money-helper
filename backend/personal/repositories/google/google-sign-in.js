import { ApiError, ErrorKind } from '../../../common/api-error.js';

const CLIENT_ID = '411746910999-23og4i0jllhbevq2rqln809s1eun5130.apps.googleusercontent.com'; // 公開的代號，不是密碼
const SCOPE = 'https://www.googleapis.com/auth/drive.file'; // 只碰得到這個網站自己建立的檔案
const SCRIPT = 'https://accounts.google.com/gsi/client';
const LEAVE_TO = 'https://accounts.google.com/o/oauth2/v2/auth';
const DENIED = '沒有允許，所以還沒有連接。';
const PROBLEMS = { popup_closed: '還沒連接，請再按一次。' };

/** 問使用者要不要讓網站存取自己的 Google 雲端硬碟。拿到的 code 交給後端換成授權。 */
export class GoogleSignIn {
  #window;
  #loading = null;

  constructor(window) {
    this.#window = window;
  }

  /** 要在按下按鈕之前先載好，不然瀏覽器會擋掉跳出來的視窗。 */
  prepare() {
    this.#loading ||= this.#loadScript();
    return this.#loading;
  }

  /** 要在按下按鈕時馬上呼叫。回傳 { code }，不能跳出視窗的瀏覽器回傳 null。 */
  requestCode(email) {
    const oauth2 = this.#window.google?.accounts?.oauth2;
    if (!oauth2) return Promise.reject(new ApiError(ErrorKind.UNAVAILABLE, 'Google 還沒載入好，請再按一次。'));
    return new Promise((resolve, reject) => {
      const fail = message => reject(new ApiError(ErrorKind.UNAUTHORIZED, message));
      oauth2
        .initCodeClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          ux_mode: 'popup',
          login_hint: email || undefined,
          callback: ({ code }) => (code ? resolve({ code }) : fail(DENIED)),
          error_callback: ({ type }) =>
            type === 'popup_failed_to_open' ? resolve(null) : fail(PROBLEMS[type] ?? '打不開 Google 的視窗，請再按一次。')
        })
        .requestCode();
    });
  }

  /** 整頁過去 Google，允許之後再回來。 */
  leave({ state, email }) {
    const params = {
      client_id: CLIENT_ID,
      redirect_uri: this.#home,
      response_type: 'code',
      scope: SCOPE,
      access_type: 'offline',
      prompt: 'consent', // 不寫的話，以前允許過的人拿不到可以一直用的授權
      state,
      ...(email && { login_hint: email })
    };
    this.#window.location.href = `${LEAVE_TO}?${new URLSearchParams(params)}`;
  }

  /** 整頁回來時，code 寫在網址裡。不是從 Google 回來的就回傳 null。 */
  readReturn(expectedState) {
    const answer = new URLSearchParams(this.#window.location.search);
    if (!expectedState || answer.get('state') !== expectedState) return null;
    return { code: answer.get('code') ?? '', redirect: this.#home, problem: answer.get('code') ? '' : DENIED };
  }

  /** 現在的網址後面那一段，回來之後要放回去。 */
  get address() {
    const { search, hash } = this.#window.location;
    return search + hash;
  }

  get #home() {
    const { origin, pathname } = this.#window.location;
    return origin + pathname;
  }

  #loadScript() {
    const { document } = this.#window;
    const loading = new Promise((resolve, reject) => {
      const tag = Object.assign(document.createElement('script'), { src: SCRIPT, async: true });
      tag.onload = resolve;
      tag.onerror = () => {
        this.#loading = null;
        tag.remove();
        reject(new ApiError(ErrorKind.OFFLINE, '現在連不上 Google，請看一下網路。'));
      };
      document.head.append(tag);
    });
    loading.catch(() => {}); // 按下連接的時候才需要告訴使用者
    return loading;
  }
}
