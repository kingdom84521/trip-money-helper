/** 用手機的位置，比對行程的點和想去的清單，猜現在在哪裡。只在手機上算，不會存位置。 */
export const PlaceSource = Object.freeze({ ITINERARY: 'itinerary', WISHLIST: 'wishlist' });

const EARTH_RADIUS = 6_371_000;
const MAX_ACCURACY = 250; // 誤差比這個大就不採用
const NEARBY = 200; // 這個距離以內才算在那裡，另外加上這次的誤差
const TOO_CLOSE_TO_TELL = 50; // 差不到這麼多，就看時間
const MAX_SUGGESTIONS = 8;

const toRadians = degrees => (degrees * Math.PI) / 180;

/** 兩點之間的直線距離，單位是公尺。 */
export function distanceBetween(a, b) {
  const lat = toRadians(b.lat - a.lat);
  const lng = toRadians(b.lng - a.lng);
  const chord = Math.sin(lat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(lng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(chord));
}

/** 現在離那一站的時間差幾分鐘；在裡面就是 0，不知道時間就排最後。 */
function minutesAway({ from, to }, now) {
  if (from === undefined || from === null) return Infinity;
  if (now < from) return from - now;
  return now > (to ?? from) ? now - (to ?? from) : 0;
}

function chooseBest(candidates, now) {
  if (!candidates.length) return null;
  const [closest] = candidates;
  const similar = candidates.filter(place => place.distance - closest.distance <= TOO_CLOSE_TO_TELL);
  return [...similar].sort((a, b) => minutesAway(a, now) - minutesAway(b, now) || a.distance - b.distance)[0];
}

/**
 * @param {{ places: { key: string, name: string, source: string, position: { lat: number, lng: number } | null, from?: number, to?: number }[], position: { lat: number, lng: number }, accuracy: number, now: number }} input
 * @returns {{ reliable: boolean, best: object | null, nearby: object[] }} nearby 照距離排，給抓錯的時候改
 */
export function matchPlaces({ places, position, accuracy, now }) {
  const measured = places
    .filter(place => place.position)
    .map(place => ({ ...place, distance: distanceBetween(position, place.position) }))
    .sort((a, b) => a.distance - b.distance);
  const reliable = accuracy <= MAX_ACCURACY;
  const within = reliable ? measured.filter(place => place.distance <= NEARBY + accuracy) : [];
  return { reliable, best: chooseBest(within, now), nearby: measured.slice(0, MAX_SUGGESTIONS) };
}
