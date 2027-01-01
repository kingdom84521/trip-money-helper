const TIMEOUT_MS = 4000;

/** 問後端還有沒有位子，見 backend/server/src/door.js。 */
export class SeatGateway {
  #server;

  constructor(server) {
    this.#server = server;
  }

  /** 回傳 { solo: { isAllowed, isCrowded }, group: { … } }。問不到就丟錯誤。 */
  async take({ id, using, isInside }) {
    const { value, status } = await this.#server.post('/seats', { id, using, isInside }, { timeout: TIMEOUT_MS });
    if (!value) throw new Error(`後端沒有回答 ${status}`);
    return value;
  }
}
