// 行程和想去的清單在地圖上的位置，讓手機可以判斷現在在哪一站。
// 每個地點只問一次 Google 地圖，問到的存在這份試算表的設定裡。一次讀取只問幾個，剩下的下次再問，才不會讀很久。
const PLACE = { PREFIX: 'place_', NOT_FOUND: '-', LIMIT: 8 };

function withPlaces_(plan) {
  const locate = locator_();
  const wishes = ledgerWishes_();
  return {
    plan: plan.map(day =>
      Object.assign({}, day, { steps: day.steps.map(step => withPosition_(step, locate(mapQuery_(step.map) || step.label))) })
    ),
    places: wishes.map(wish =>
      withPosition_({ name: wish.name }, locate(mapQuery_(wish.map) || [wish.name, wish.city].filter(Boolean).join(' ')))
    )
  };
}

function withPosition_(place, position) {
  return position ? Object.assign({}, place, { position: position }) : place;
}

// 地圖網址裡寫的地點。看不出來就回傳空的
function mapQuery_(url) {
  const found = /[?&](?:query|q|destination)=([^&]+)/.exec(url || '');
  if (!found) return '';
  try {
    return decodeURIComponent(found[1].replace(/\+/g, ' ')).trim();
  } catch (e) {
    return '';
  }
}

function locator_() {
  const props = PropertiesService.getScriptProperties();
  const known = props.getProperties();
  let asked = 0;
  return query => {
    const at = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(query);
    if (at) return { lat: Number(at[1]), lng: Number(at[2]) };
    const key = PLACE.PREFIX + shortHash_(query);
    if (!known[key] && asked < PLACE.LIMIT) {
      asked++;
      const found = geocode_(query);
      if (found) props.setProperty(key, (known[key] = found));
    }
    const [lat, lng] = (known[key] || '').split(',').map(Number);
    return known[key] && known[key] !== PLACE.NOT_FOUND ? { lat: lat, lng: lng } : null;
  };
}

// 問不到（今天的次數用完了、暫時連不上）就回傳空的，下次再問
function geocode_(query) {
  try {
    const answer = Maps.newGeocoder().setLanguage('zh-TW').geocode(query);
    if (answer.status === 'ZERO_RESULTS') return PLACE.NOT_FOUND;
    if (answer.status !== 'OK') return '';
    const at = answer.results[0].geometry.location;
    return at.lat.toFixed(6) + ',' + at.lng.toFixed(6);
  } catch (e) {
    return '';
  }
}

function shortHash_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.newBlob(text).getBytes());
  return Utilities.base64EncodeWebSafe(bytes).slice(0, 16);
}
