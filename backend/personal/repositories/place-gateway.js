/** 請後端問 Google 地圖，見 backend/server/src/index.js 的 POST /places。 */
export class PlaceGateway {
  #server;

  constructor(server) {
    this.#server = server;
  }

  /** find 是只要確定找得到的，locate 是要座標的，都是 [{ map, label }]。照順序回傳每一個的結果。 */
  async ask({ grant, find, locate }) {
    const { value, error } = await this.#server.post('/places', { grant, find, locate });
    if (!value) throw new Error(error ?? '後端沒有回答');
    return value;
  }
}
