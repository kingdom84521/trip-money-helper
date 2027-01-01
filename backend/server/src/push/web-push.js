import { fromBase64, join, toBase64, toBytes } from '../bytes.js';

/**
 * 用瀏覽器標準的 Web Push 送通知，不需要信箱、電話或其他帳號。
 * RFC 8292（證明是我們送的）、RFC 8291 和 RFC 8188（內容加密，中間的伺服器看不到內容）。
 */
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const SIGNING = { name: 'ECDSA', namedCurve: 'P-256' };
const VALID_SECONDS = 43_200;
const KEEP_SECONDS = '86400'; // 手機沒有網路的話，幫我們留一天
const RECORD_SIZE = [0, 0, 16, 0];
const LAST_RECORD = [2];

/** 產生一次就固定。換掉的話，大家的手機都要重新登記。回傳可以存起來的 { private, public }。 */
export async function createPushKeys() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(SIGNING, true, ['sign', 'verify']);
  return {
    private: await crypto.subtle.exportKey('jwk', privateKey),
    public: toBase64(await crypto.subtle.exportKey('raw', publicKey))
  };
}

async function derive(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/** 只有那支手機解得開。 */
export async function encryptFor({ p256dh, auth }, text) {
  const phone = fromBase64(p256dh);
  const mine = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const minePublic = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const phoneKey = await crypto.subtle.importKey('raw', phone, CURVE, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: phoneKey }, mine.privateKey, 256);
  const secret = await derive(shared, fromBase64(auth), join(toBytes('WebPush: info\0'), phone, minePublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(secret, salt, toBytes('Content-Encoding: aes128gcm\0'), 16);
  const iv = await derive(secret, salt, toBytes('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, join(toBytes(text), LAST_RECORD));
  return join(salt, RECORD_SIZE, [minePublic.length], minePublic, new Uint8Array(sealed));
}

export async function signFor(endpoint, { keys, site, now }) {
  const part = content => toBase64(toBytes(JSON.stringify(content)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + VALID_SECONDS, sub: site };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const key = await crypto.subtle.importKey('jwk', keys.private, SIGNING, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, toBytes(unsigned));
  return `vapid t=${unsigned}.${toBase64(signature)}, k=${keys.public}`;
}

export class WebPush {
  #fetch;
  #site;
  #now;

  constructor({ fetch, site, now = Date.now }) {
    this.#fetch = fetch;
    this.#site = site;
    this.#now = now;
  }

  /** 回傳通知伺服器回的代碼，連不上就是 0。 */
  async send({ endpoint, p256dh, auth }, { title, body }, keys) {
    try {
      const response = await this.#fetch(endpoint, {
        method: 'POST',
        headers: {
          TTL: KEEP_SECONDS,
          Urgency: 'high',
          'Content-Type': 'application/octet-stream',
          'Content-Encoding': 'aes128gcm',
          Authorization: await signFor(endpoint, { keys, site: this.#site, now: this.#now() })
        },
        body: await encryptFor({ p256dh, auth }, JSON.stringify({ title, body }))
      });
      if (!response.ok) console.error('push', response.status, (await response.text()).slice(0, 200));
      return response.status;
    } catch (error) {
      console.error('push', error.message);
      return 0;
    }
  }
}
