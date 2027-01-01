const PURPOSE = new TextEncoder().encode('trip-money-helper refresh token');
const IV_BYTES = 12;

/** 開團的人的 Google 授權要加密再存。鑰匙從 Cloudflare 裡的密碼算出來，只拿到儲存的內容解不開。 */
export class Vault {
  #key;

  constructor(secret) {
    this.#key = deriveKey(secret);
  }

  async lock(text) {
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.#key, new TextEncoder().encode(text));
    return { iv, data: new Uint8Array(data) };
  }

  async unlock({ iv, data }) {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await this.#key, data));
  }
}

async function deriveKey(secret) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: PURPOSE },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
