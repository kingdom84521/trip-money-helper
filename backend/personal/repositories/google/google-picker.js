import { ApiError, ErrorKind } from '../../../common/api-error.js';

const SCRIPT = 'https://apis.google.com/js/api.js';
const PROJECT = '411746910999'; // 這個網站在 Google Cloud 的專案編號

/** Google 選檔案的視窗。選過的檔案，這個網站才讀得到。 */
export class GooglePicker {
  #window;
  #key;
  #loading = null;

  constructor(window, key) {
    this.#window = window;
    this.#key = key;
  }

  /** 先載好，按下去才會馬上打開。 */
  prepare() {
    this.#loading ||= this.#load();
    return this.#loading;
  }

  /** 選一份試算表，回傳它的代號。沒有選就是空的。 */
  async pickSpreadsheet(token) {
    await this.prepare();
    const { picker } = this.#window.google;
    return new Promise(resolve => {
      const view = new picker.DocsView(picker.ViewId.SPREADSHEETS).setMode(picker.DocsViewMode.LIST);
      new picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(token)
        .setDeveloperKey(this.#key)
        .setAppId(PROJECT)
        .setLocale('zh-TW')
        .setCallback(answer => {
          if (answer[picker.Response.ACTION] === picker.Action.PICKED)
            resolve(answer[picker.Response.DOCUMENTS][0][picker.Document.ID]);
          if (answer[picker.Response.ACTION] === picker.Action.CANCEL) resolve('');
        })
        .build()
        .setVisible(true);
    });
  }

  #load() {
    const { document } = this.#window;
    const loading = new Promise((resolve, reject) => {
      const fail = () => {
        this.#loading = null;
        reject(new ApiError(ErrorKind.OFFLINE, '現在連不上 Google，請看一下網路，再按一次。'));
      };
      const tag = Object.assign(document.createElement('script'), { src: SCRIPT, async: true });
      tag.onload = () => this.#window.gapi.load('picker', { callback: resolve, onerror: fail });
      tag.onerror = fail;
      document.head.append(tag);
    });
    loading.catch(() => {}); // 按下去的時候才需要告訴使用者
    return loading;
  }
}
