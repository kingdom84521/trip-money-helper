import { ApiError, ErrorKind } from '../../../common/api-error.js';

const CLIENT_ID = '411746910999-23og4i0jllhbevq2rqln809s1eun5130.apps.googleusercontent.com'; // 公開的代號，不是密碼
const SCOPE = 'https://www.googleapis.com/auth/drive.file'; // 只碰得到這個網站自己建立的檔案
const SCRIPT = 'https://accounts.google.com/gsi/client';
const REDIRECT = 'https://accounts.google.com/o/oauth2/v2/auth';

/** 問使用者要不要讓網站存取自己的 Google 雲端硬碟。 */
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

  /** 要在按下按鈕時呼叫。不能跳出視窗的瀏覽器回傳 null。 */
  requestToken(email) {
    const oauth2 = this.#window.google?.accounts?.oauth2;
    if (!oauth2) return Promise.reject(new ApiError(ErrorKind.UNAVAILABLE, 'Google 還沒載入好，請再按一次。'));
    return new Promise((resolve, reject) => {
      oauth2
        .initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          prompt: '',
          login_hint: email || undefined,
          callback: response => settle(() => readToken(response), { resolve, reject }),
          error_callback: ({ type }) => {
            if (type === 'popup_failed_to_open') resolve(null);
            else
              reject(
                new ApiError(
                  ErrorKind.UNAUTHORIZED,
                  type === 'popup_closed' ? '還沒連接，請再按一次。' : '打不開 Google 的視窗，請再按一次。'
                )
              );
          }
        })
        .requestAccessToken();
    });
  }

  /** 整頁過去 Google，允許之後再回來。 */
  leave(state) {
    const { origin, pathname } = this.#window.location;
    const params = { client_id: CLIENT_ID, redirect_uri: origin + pathname, response_type: 'token', scope: SCOPE, state };
    this.#window.location.href = `${REDIRECT}?${new URLSearchParams(params)}`;
  }

  /** 整頁回來時，權限寫在網址的 # 後面。不是從 Google 回來的就回傳 null。 */
  readReturn(expectedState) {
    const answer = new URLSearchParams(this.#window.location.hash.slice(1));
    if (!expectedState || answer.get('state') !== expectedState) return null;
    this.#window.history.replaceState(null, '', this.#window.location.pathname);
    return readToken(Object.fromEntries(answer));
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

function settle(work, { resolve, reject }) {
  try {
    resolve(work());
  } catch (error) {
    reject(error);
  }
}

function readToken({ access_token: token, expires_in: seconds, scope }) {
  if (!token || !String(scope).includes(SCOPE)) throw new ApiError(ErrorKind.UNAUTHORIZED, '沒有允許，所以還不能同步。');
  return { token, seconds: Number(seconds) };
}
