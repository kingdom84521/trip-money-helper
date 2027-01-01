/** build 的設定，見 frontend/.env.*。 */
const { VITE_DEVELOPER_BUILD, VITE_ALLOW_COMPUTER, VITE_SERVER_URL, VITE_PICKER_KEY, BASE_URL } = import.meta.env;

export const isDeveloperBuild = VITE_DEVELOPER_BUILD === 'true';
export const allowsComputer = VITE_ALLOW_COMPUTER === 'true';
/** 後端在 Cloudflare 的網址，空的就不會連。 */
export const serverUrl = VITE_SERVER_URL;
/** Google 選檔案的視窗用的公開代號，只能在這個網站用。 */
export const pickerKey = VITE_PICKER_KEY;
export const baseUrl = BASE_URL;
export const version = __APP_VERSION__;

export const APP_NAME = '旅遊錢錢助手';
