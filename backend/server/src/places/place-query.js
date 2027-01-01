const COORDINATES = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;

function paramsOf(url) {
  try {
    return new URL(url).searchParams;
  } catch {
    return new URLSearchParams();
  }
}

/**
 * 一個地點要怎麼問 Google 地圖：{ text } 是要找的文字，{ id } 是地圖網址裡已經寫好的代號，
 * { position } 是網址裡直接寫座標，不用問。fallback 是沒有地圖網址的時候用的名稱。
 */
export function placeQuery(map, fallback) {
  const params = paramsOf(map);
  const id = params.get('query_place_id') || params.get('destination_place_id') || '';
  const text = ['query', 'q', 'destination'].map(name => params.get(name)?.trim()).find(Boolean) || fallback;
  const found = COORDINATES.exec(text);
  if (found) return { text, position: { lat: Number(found[1]), lng: Number(found[2]) } };
  return { text, ...(id && { id }) };
}
