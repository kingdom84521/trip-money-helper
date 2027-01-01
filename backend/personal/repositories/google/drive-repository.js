import { ApiError, ErrorKind } from '../../../common/api-error.js';
import { newId } from '../../../common/ids.js';
import { joinProperties, readJoin } from './join-properties.js';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const ABOUT = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)';
const SPREADSHEET = 'application/vnd.google-apps.spreadsheet';
const FOLDER = 'application/vnd.google-apps.folder';

/** 私人的試算表怎麼分頁。換了分法就另外開一份新的，舊的留著。 */
const MODEL = '2';
const PUBLIC_SUFFIXES = [':open', ':group'];

const query = params => new URLSearchParams(params);
const hasTag = (key, value) => `appProperties has { key='${key}' and value='${value}' } and trashed=false`;

const isRetired = ({ trip, model }) => !trip || (model !== MODEL && !PUBLIC_SUFFIXES.some(suffix => trip.endsWith(suffix)));

/** 使用者自己的雲端硬碟。檔案上有看不見的標記（appProperties），所以改名字、搬位置都還認得。 */
export class DriveRepository {
  #client;

  constructor(client) {
    this.#client = client;
  }

  /** 這個網站以前建立過的試算表，舊的在前面。 */
  async listTripFiles() {
    const params = {
      q: hasTag('tripSplit', 'solo'),
      orderBy: 'createdTime',
      pageSize: 1000,
      fields: 'files(id,name,appProperties)'
    };
    const { files } = await this.#client.json(`${FILES}?${query(params)}`);
    return files.map(({ id, name, appProperties = {} }) => ({
      id,
      name,
      key: appProperties.trip,
      was: appProperties.was,
      isRetired: isRetired(appProperties),
      join: readJoin(appProperties)
    }));
  }

  createTripFile(name, key) {
    return this.#create({ name, mimeType: SPREADSHEET, appProperties: { tripSplit: 'solo', trip: key, model: MODEL } });
  }

  /** 太長存不下就是 null。 */
  joinProperties(trip) {
    return joinProperties(trip);
  }

  tag(id, properties) {
    return this.#patch(id, { appProperties: properties });
  }

  /** 「只有我」的團變成一起的團：同一份檔案換一個代號，並記得原本是誰。 */
  reassign(id, key, was) {
    return this.tag(id, { tripSplit: 'solo', trip: key, model: MODEL, ...(was && { was }) });
  }

  retire({ id, name }) {
    return this.#patch(id, { name: `${name}（舊版）`, appProperties: { tripSplit: 'old' } });
  }

  trash(id) {
    return this.#patch(id, { trashed: true });
  }

  async isGone(id) {
    try {
      return (await this.#client.json(`${FILES}/${id}?fields=trashed`)).trashed;
    } catch (error) {
      if (error.kind === ErrorKind.NOT_FOUND) return true;
      throw error;
    }
  }

  /** 這個 Google 帳號的 { email, name }。 */
  async owner() {
    const { user } = await this.#client.json(ABOUT);
    return { email: user.emailAddress, name: user.displayName ?? '' };
  }

  async photoFolder(key, name) {
    const params = { q: hasTag('photos', key), orderBy: 'createdTime', fields: 'files(id)' };
    const { files } = await this.#client.json(`${FILES}?${query(params)}`);
    return files[0]?.id || this.#create({ name, mimeType: FOLDER, appProperties: { photos: key } });
  }

  async uploadPhoto(blob, { name, folder }) {
    const boundary = `split${newId()}`;
    const about = JSON.stringify({ name, mimeType: 'image/jpeg', parents: [folder] });
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`
    ]);
    try {
      const response = await this.#client.send(UPLOAD, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body
      });
      return (await response.json()).id;
    } catch (error) {
      if (error.kind === ErrorKind.UNAUTHORIZED) throw error;
      throw new ApiError(ErrorKind.UNAVAILABLE, '圖片還沒存到雲端硬碟，等一下會再試。');
    }
  }

  async downloadPhoto(id) {
    return (await this.#client.send(`${FILES}/${id}?alt=media`)).blob();
  }

  async #create(file) {
    return (await this.#client.json(`${FILES}?fields=id`, { method: 'POST', body: file })).id;
  }

  #patch(id, body) {
    return this.#client.json(`${FILES}/${id}?fields=id`, { method: 'PATCH', body });
  }
}
