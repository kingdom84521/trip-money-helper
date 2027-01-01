import { distanceText, mapsCredit } from '../../../../entities/place/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api, longDate, toClock } from '../../../../shared/api/index.js';
import { h, locateOnce } from '../../../../shared/lib/index.js';
import { icon } from '../../../../shared/ui/index.js';

const NOWHERE = '不在行程裡';
const UNPICKED = '還沒選地點'; // 沒有行程助手的日子不會自動抓，要自己選

/** 打勾和時間猜的那一站有座標、但是人不在附近，就不是在那裡。沒有座標的不知道，先留著。 */
function isElsewhere(record, date) {
  const step = api.itinerary.steps(currentTrip.id, date).find(({ key }) => key === record.stop);
  return Boolean(step?.position);
}

/** 問手機現在的位置，比對行程的點和想去的清單。自己改過地點就不動。 */
export async function locatePlace(page) {
  const { record } = page.state;
  if (!record.auto || record.date !== api.clock.today() || !api.itinerary.hasPositions(currentTrip.id, record.date)) return;
  const located = await locateOnce();
  const isStillSame = page.state.record.auto && page.state.record.date === record.date; // 等位置的時候可能過了午夜，或自己選了地點
  if (!located || !isStillSame) return;
  const { reliable, best, nearby } = api.itinerary.locate(currentTrip.id, record.date, located);
  if (!reliable) return;
  const stop = best ? best.key : isElsewhere(page.state.record, record.date) ? '' : page.state.record.stop;
  const places = nearby.map(({ position, ...place }) => place); // 座標不留下來
  Object.assign(page.state, { nearby: places, accuracy: located.accuracy, record: { ...page.state.record, stop } });
  if (page.isShown) page.touch();
}

function emptyText({ date, auto }) {
  const { itinerary } = api;
  const { id } = currentTrip;
  return auto && itinerary.isPlanned(id, date) && !itinerary.isAssisted(id, date) ? UNPICKED : NOWHERE;
}

function whenText(record, nearby = []) {
  const time = record.auto && record.date === api.clock.today() ? toClock(api.clock.minutes()) : '';
  const place = nearby.find(({ key }) => key === record.stop);
  return [`${longDate(record.date)}${time}`, place && `離你 ${distanceText(place.distance)}`].filter(Boolean).join('，');
}

/** 在哪裡花的。自動抓的，抓錯了點進去改。 */
export const placeRow = page =>
  page.live(() => {
    const { record, nearby } = page.state;
    return h(
      'button',
      { type: 'button', class: 'row place', onclick: () => page.open('place', {}) },
      icon('pin', 22),
      h(
        'span',
        { class: 'what' },
        h('b', {}, record.stop || emptyText(record)),
        h('span', { class: 'muted' }, whenText(record, nearby)),
        nearby?.some(({ isFromGoogle }) => isFromGoogle) && mapsCredit()
      ),
      icon('next', 18)
    );
  });
