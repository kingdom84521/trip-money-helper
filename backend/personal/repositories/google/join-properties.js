/**
 * 一起的團要有連結才打得開，所以跟自己的名字和代號一起記在私人試算表的標記裡，換手機才帶得回來。
 * 這種標記只有這個網站讀得到，把試算表分享給別人也看不到。Google 規定一個標記最多 124 個位元組，所以切成幾段。
 */
const PARTS = [0, 1, 2, 3];
const PART_LENGTH = 100;
const MAX_NAME_BYTES = 110;

export function joinProperties({ id, key, me, member, tag, owner }) {
  const text = `${id} ${key}`;
  if (text.length > PARTS.length * PART_LENGTH) return null;
  const fits = new TextEncoder().encode(me).length < MAX_NAME_BYTES;
  const parts = PARTS.map(part => [`join${part}`, text.slice(part * PART_LENGTH, (part + 1) * PART_LENGTH) || null]);
  return {
    me: (fits && me) || null,
    member: member && tag ? `${member} ${tag}` : null,
    owner: owner || null,
    ...Object.fromEntries(parts)
  };
}

export function readJoin(properties) {
  const text = PARTS.map(part => properties[`join${part}`] || '').join('');
  const [id, key] = text.split(' ');
  const [member, tag] = (properties.member || '').split(' ');
  return key
    ? { id, key, me: properties.me || '', ...(tag && { member, tag }), ...(properties.owner && { owner: properties.owner }) }
    : null;
}
