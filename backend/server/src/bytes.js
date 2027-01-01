/** 通知用的位元組和網址可以放的 base64。 */
export const fromBase64 = text => {
  const padded = String(text || '')
    .replaceAll('-', '+')
    .replaceAll('_', '/');
  try {
    return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
};

export const toBase64 = bytes =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

export const toBytes = text => new TextEncoder().encode(text);

export const join = (...parts) => Uint8Array.from(parts.flatMap(part => [...part]));
