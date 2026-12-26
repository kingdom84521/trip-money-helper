// ===== 手機通知 =====
// 用瀏覽器標準的 Web Push 送通知，不需要信箱、電話或其他帳號。
// 每支手機按下「允許通知」後，瀏覽器會給一組只能送到那支手機的代碼，存在指令碼屬性 phone_ 開頭的項目。
// Apps Script 沒有內建需要的加密，所以下半部照標準自己算：
//   RFC 8292（證明是我們送的）、RFC 8291 和 RFC 8188（內容加密，中間的伺服器看不到內容）。

// Apps Script 不支援 0n 這種寫法，所以先把用到的大整數準備好
const N0 = BigInt(0), N1 = BigInt(1), N2 = BigInt(2), N3 = BigInt(3), N4 = BigInt(4), N8 = BigInt(8), N127 = BigInt(127);

const PUSH = {
  SITE: 'https://kingdom84521.github.io/trip-split/',
  PRIVATE: 'push_private', PUBLIC: 'push_public', PHONE: 'phone_',
  HOSTS: /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|[\w-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\//
};

// 產生一次就固定。換掉的話，大家都要重新允許通知
function setUpPush_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(PUSH.PRIVATE)) return;
  const d = randomScalar_();
  props.setProperties({ [PUSH.PRIVATE]: toUrl64_(bigToBytes_(d, 32)), [PUSH.PUBLIC]: toUrl64_(pointToBytes_(ecMul_(d, EC.G))) });
}

// ----- 網頁會呼叫的函式 -----

function webSavePhone(key, name, sub) {
  checkKey_(key);
  const slot = memberNames_(SpreadsheetApp.getActive()).indexOf(name);
  if (slot < 0) throw new Error('找不到這個名字，請重新整理網頁。');
  const endpoint = String((sub && sub.endpoint) || '');
  const keys = (sub && sub.keys) || {};
  if (endpoint.length > 1000 || !PUSH.HOSTS.test(endpoint)) throw new Error('這個瀏覽器的通知還沒有支援。');
  if (fromUrl64_(keys.p256dh).length !== 65 || fromUrl64_(keys.auth).length !== 16) throw new Error('通知的資料不完整，請再按一次。');
  PropertiesService.getScriptProperties().setProperty(phoneKey_(endpoint),
    JSON.stringify({ slot: slot, endpoint: endpoint, p256dh: keys.p256dh, auth: keys.auth }));
  return {};
}

function webRemovePhone(key, endpoint) {
  checkKey_(key);
  PropertiesService.getScriptProperties().deleteProperty(phoneKey_(String(endpoint)));
  return {};
}

function webTestPush(key, name) {
  checkKey_(key);
  const slot = memberNames_(SpreadsheetApp.getActive()).indexOf(name);
  const result = pushTo_(slot, '通知可以用了', '有人給你錢的時候，會像這樣通知你。');
  if (result.status !== 'sent') throw new Error('沒有送出去（' + (result.codes.join('、') || '這個人還沒有允許通知') + '）。請關掉通知，再重新允許一次。');
  return {};
}

// ----- 送通知 -----

// 通知收錢的人。送不出去也不影響記帳
// 回傳：sent 送了、self 收錢的人自己記的、none 還沒允許通知、failed 送失敗
function notifyPayee_(book, names, r) {
  if (r.by === r.to) return 'self';
  try {
    const debt = webDebts_(book).find(d => d.from === r.from && d.to === r.to);
    const amount = n => Math.round(n).toLocaleString('en-US');
    return pushTo_(names.indexOf(r.to),
      r.from + '給了你 ' + amount(r.amount) + ' ' + WEB.CURRENCIES.find(c => c.name === r.currency).unit,
      '用' + r.method + '給的。' + (debt ? '還要給你 ' + amount(debt.jpy) + ' ' + WEB.CURRENCIES[0].unit + '，或 ' + amount(debt.twd) + ' ' + WEB.CURRENCIES[1].unit + '。' : '現在沒有欠你錢了。')).status;
  } catch (err) {
    console.error(err);
    return 'failed';
  }
}

// 送到這個人允許過的每一支手機。codes 是失敗時通知伺服器回的代碼
function pushTo_(slot, title, body) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const phones = Object.keys(all).filter(k => k.startsWith(PUSH.PHONE)).map(k => ({ key: k, sub: JSON.parse(all[k]) })).filter(p => p.sub.slot === slot);
  if (!phones.length) return { status: 'none', codes: [] };
  const text = JSON.stringify({ title: title, body: body });
  const responses = UrlFetchApp.fetchAll(phones.map(p => pushRequest_(p.sub, text, all[PUSH.PRIVATE], all[PUSH.PUBLIC], Date.now())));
  let sent = false;
  const codes = [];
  responses.forEach((res, i) => {
    const code = res.getResponseCode();
    if (code >= 200 && code < 300) { sent = true; return; }
    codes.push(code + ' ' + res.getContentText().replace(/\s+/g, ' ').slice(0, 80));
    console.error('通知送不出去：' + code + ' ' + res.getContentText().slice(0, 200));
    if (code === 404 || code === 410) props.deleteProperty(phones[i].key); // 那支手機已經關掉通知
  });
  return { status: sent ? 'sent' : 'failed', codes: codes };
}

function phoneKey_(endpoint) {
  return PUSH.PHONE + toUrl64_(sha256_(utf8_(endpoint))).slice(0, 24);
}

function pushRequest_(sub, text, privateKey, publicKey, now) {
  const part = o => toUrl64_(utf8_(JSON.stringify(o)));
  const origin = sub.endpoint.match(/^https:\/\/[^/]+/)[0];
  const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: origin, exp: Math.floor(now / 1000) + 43200, sub: PUSH.SITE });
  const token = unsigned + '.' + toUrl64_(ecSign_(bytesToBig_(fromUrl64_(privateKey)), sha256_(utf8_(unsigned))));
  return {
    url: sub.endpoint, method: 'post', contentType: 'application/octet-stream', muteHttpExceptions: true,
    headers: { 'TTL': '86400', 'Urgency': 'high', 'Content-Encoding': 'aes128gcm', 'Authorization': 'vapid t=' + token + ', k=' + publicKey },
    payload: signed_(encryptPush_(utf8_(text), fromUrl64_(sub.p256dh), fromUrl64_(sub.auth)))
  };
}

// ----- 內容加密（RFC 8291、RFC 8188） -----

function encryptPush_(plain, phonePublic, auth) {
  const d = randomScalar_();
  const mine = pointToBytes_(ecMul_(d, EC.G));
  const shared = bigToBytes_(ecMul_(d, bytesToPoint_(phonePublic))[0], 32);
  const salt = randomBytes_(16);
  const ikm = hmac_(hmac_(auth, shared), utf8_('WebPush: info\0').concat(phonePublic, mine, [1]));
  const prk = hmac_(salt, ikm);
  const key = hmac_(prk, utf8_('Content-Encoding: aes128gcm\0').concat([1])).slice(0, 16);
  const nonce = hmac_(prk, utf8_('Content-Encoding: nonce\0').concat([1])).slice(0, 12);
  return salt.concat([0, 0, 16, 0], [mine.length], mine, aesGcm_(key, nonce, plain.concat([2])));
}

function aesGcm_(key, nonce, plain) {
  const encrypt = aesBlock_(key);
  const counter = i => nonce.concat([i >>> 24, i >>> 16 & 255, i >>> 8 & 255, i & 255]);
  const out = [];
  for (let i = 0; i < plain.length; i += 16) {
    const stream = encrypt(counter(2 + i / 16));
    plain.slice(i, i + 16).forEach((b, j) => out.push(b ^ stream[j]));
  }
  const h = bytesToBig_(encrypt(new Array(16).fill(0)));
  const R = BigInt(0xe1) << BigInt(120);
  const times = x => {
    let z = N0, v = h;
    for (let i = N127; i >= N0; i--) {
      if (x >> i & N1) z ^= v;
      v = v & N1 ? v >> N1 ^ R : v >> N1;
    }
    return z;
  };
  let y = N0;
  for (let i = 0; i < out.length; i += 16) {
    const block = out.slice(i, i + 16);
    while (block.length < 16) block.push(0);
    y = times(y ^ bytesToBig_(block));
  }
  y = times(y ^ BigInt(out.length * 8));
  const mask = encrypt(counter(1));
  return out.concat(bigToBytes_(y, 16).map((b, i) => b ^ mask[i]));
}

function aesBlock_(key) {
  const double = b => (b << 1 ^ (b & 128 ? 0x11b : 0)) & 255;
  const box = [];
  for (let p = 1, q = 1, first = true; first || p !== 1; first = false) {
    p = p ^ double(p);
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255;
    if (q & 128) q ^= 9;
    const r = n => (q << n | q >> 8 - n) & 255;
    box[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 0x63;
  }
  box[0] = 0x63;
  const w = key.slice();
  for (let i = 16, round = 1; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) {
      t = [box[t[1]] ^ round, box[t[2]], box[t[3]], box[t[0]]];
      round = double(round);
    }
    t.forEach((b, j) => w.push(w[i - 16 + j] ^ b));
  }
  return input => {
    let s = input.map((b, i) => b ^ w[i]);
    for (let round = 1; round <= 10; round++) {
      s = s.map((b, i) => box[s[(i + 4 * (i % 4)) % 16]]);
      if (round < 10) {
        s = s.map((b, i) => {
          const c = i - i % 4, at = n => s[c + (i + n) % 4];
          return double(at(0)) ^ double(at(1)) ^ at(1) ^ at(2) ^ at(3);
        });
      }
      s = s.map((b, i) => b ^ w[round * 16 + i]);
    }
    return s;
  };
}

// ----- 橢圓曲線 P-256 -----

const EC = {
  p: BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'),
  n: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
  b: BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'),
  G: [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
    BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')]
};

function mod_(a, m) {
  const r = a % m;
  return r < N0 ? r + m : r;
}

function inverse_(a, m) {
  let [r, s, x, y] = [m, mod_(a, m), N0, N1];
  while (s) {
    const q = r / s;
    [r, s, x, y] = [s, r - q * s, y, x - q * y];
  }
  return mod_(x, m);
}

function ecMul_(k, point) {
  const p = EC.p;
  const [x2, y2] = point;
  let X = N0, Y = N1, Z = N0;
  for (const bit of k.toString(2)) {
    if (Z) {
      const yy = mod_(Y * Y, p), s = mod_(N4 * X * yy, p), zz = mod_(Z * Z, p);
      const m = mod_(N3 * (X - zz) * (X + zz), p);
      const x = mod_(m * m - N2 * s, p);
      [X, Y, Z] = [x, mod_(m * (s - x) - N8 * yy * yy, p), mod_(N2 * Y * Z, p)];
    }
    if (bit !== '1') continue;
    if (!Z) { [X, Y, Z] = [x2, y2, N1]; continue; }
    const zz = mod_(Z * Z, p), h = mod_(x2 * zz - X, p), r = mod_(y2 * zz * Z - Y, p);
    if (!h) throw new Error('橢圓曲線計算失敗');
    const hh = mod_(h * h, p), hhh = mod_(h * hh, p), v = mod_(X * hh, p);
    const x = mod_(r * r - hhh - N2 * v, p);
    [X, Y, Z] = [x, mod_(r * (v - x) - Y * hhh, p), mod_(Z * h, p)];
  }
  const i = inverse_(Z, p), ii = mod_(i * i, p);
  return [mod_(X * ii, p), mod_(Y * ii * i, p)];
}

function ecSign_(d, digest) {
  const e = bytesToBig_(digest);
  while (true) {
    const k = randomScalar_();
    const r = mod_(ecMul_(k, EC.G)[0], EC.n);
    const s = mod_(inverse_(k, EC.n) * (e + r * d), EC.n);
    if (r && s) return bigToBytes_(r, 32).concat(bigToBytes_(s, 32));
  }
}

function pointToBytes_(point) {
  return [4].concat(bigToBytes_(point[0], 32), bigToBytes_(point[1], 32));
}

function bytesToPoint_(bytes) {
  const x = bytesToBig_(bytes.slice(1, 33)), y = bytesToBig_(bytes.slice(33));
  if (bytes[0] !== 4 || x >= EC.p || y >= EC.p || mod_(y * y - (x * x * x - N3 * x + EC.b), EC.p)) throw new Error('通知的資料不正確');
  return [x, y];
}

// ----- 位元組。Apps Script 的位元組是 -128 到 127，這裡一律用 0 到 255 -----

function signed_(bytes) { return bytes.map(b => b > 127 ? b - 256 : b); }
function unsigned_(bytes) { return Array.from(bytes, b => b & 255); }
function utf8_(text) { return unsigned_(Utilities.newBlob(text).getBytes()); }
function sha256_(bytes) { return unsigned_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signed_(bytes))); }
function hmac_(key, bytes) { return unsigned_(Utilities.computeHmacSha256Signature(signed_(bytes), signed_(key))); }
function toUrl64_(bytes) { return Utilities.base64EncodeWebSafe(signed_(bytes)).replace(/=+$/, ''); }
function fromUrl64_(text) {
  const t = String(text || '');
  if (!/^[\w-]+$/.test(t)) return [];
  return unsigned_(Utilities.base64DecodeWebSafe(t + '==='.slice((t.length + 3) % 4)));
}
function bytesToBig_(bytes) { return BigInt('0x' + bytes.map(b => b.toString(16).padStart(2, '0')).join('')); }
function bigToBytes_(n, length) { return n.toString(16).padStart(length * 2, '0').match(/../g).map(h => parseInt(h, 16)); }
function randomBytes_(length) { return sha256_(utf8_([1, 2, 3, 4].map(() => Utilities.getUuid()).join(''))).slice(0, length); }
function randomScalar_() {
  while (true) {
    const k = bytesToBig_(randomBytes_(32));
    if (k > N0 && k < EC.n) return k;
  }
}