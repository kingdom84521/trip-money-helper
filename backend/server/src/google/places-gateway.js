const URL_BASE = 'https://places.googleapis.com/v1/places';
const TIMEOUT_MS = 5000;
const LANGUAGE = 'zh-TW';
const NO_SUCH_PLACE = [400, 404];

/** Google 地圖。找地點的代號不用錢也沒有上限；問位置每個月有免費的次數，見 place-budget.js。 */
export class PlacesGateway {
  #fetch;
  #key;

  constructor({ fetch, key }) {
    this.#fetch = fetch;
    this.#key = key;
  }

  /** 還沒設定金鑰的話就不查。 */
  get isReady() {
    return Boolean(this.#key);
  }

  /** 回傳地點的代號，找不到是空的。連不上就丟錯誤，下次再問。 */
  async findId(textQuery) {
    const { places = [] } = await this.#ask(':searchText', 'places.id', {
      method: 'POST',
      body: JSON.stringify({ textQuery, languageCode: LANGUAGE, pageSize: 1 })
    });
    return places[0]?.id ?? '';
  }

  /** 回傳 { lat, lng }，這個代號已經沒有了是 null。 */
  async locate(id) {
    const { location } = await this.#ask(`/${encodeURIComponent(id)}`, 'location');
    return location ? { lat: location.latitude, lng: location.longitude } : null;
  }

  async #ask(path, fields, init = {}) {
    const response = await this.#fetch(URL_BASE + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.#key, 'X-Goog-FieldMask': fields },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (response.ok) return response.json();
    const problem = await response.text();
    console.error('places', response.status, problem.slice(0, 300));
    if (path !== ':searchText' && NO_SUCH_PLACE.includes(response.status)) return {};
    throw new Error(`Google 地圖 ${response.status}`);
  }
}
