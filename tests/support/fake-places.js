const SEARCH = 'https://places.googleapis.com/v1/places:searchText';
const DETAILS = /^https:\/\/places\.googleapis\.com\/v1\/places\/([^/:]+)$/;

/** 假的 Google 地圖。known 是 { 地點: { lat, lng } }，不認得的就找不到。 */
export class FakePlaces {
  known = {};
  searched = [];
  located = [];
  isDown = false;

  handles(url) {
    return url.startsWith('https://places.googleapis.com/');
  }

  handle(url, body) {
    if (this.isDown) return { status: 429, json: {} };
    if (url === SEARCH) return { status: 200, json: this.#search(JSON.parse(body).textQuery) };
    const name = decodeURIComponent(DETAILS.exec(url)[1]).slice('id-'.length);
    this.located.push(name);
    const at = this.known[name];
    return at ? { status: 200, json: { location: { latitude: at.lat, longitude: at.lng } } } : { status: 404, json: {} };
  }

  #search(text) {
    this.searched.push(text);
    return this.known[text] ? { places: [{ id: `id-${text}` }] } : {};
  }
}
