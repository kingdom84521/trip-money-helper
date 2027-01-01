import { distanceText, mapsCredit } from '../../../../entities/place/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api, PlaceSource, toClock } from '../../../../shared/api/index.js';
import { button, muted, pageHeader, row } from '../../../../shared/ui/index.js';

/** 把選的地點寫回記帳的那一頁。自己選過就不再自動抓。 */
function pick(page, stop) {
  const { parentState } = page;
  Object.assign(parentState, { record: { ...parentState.record, stop, auto: false } });
  page.back();
}

function sourceText({ source, from, to }) {
  if (source === PlaceSource.WISHLIST) return '想去的清單';
  if (from === undefined) return '行程';
  return to === undefined || to === from ? `行程，${toClock(from)}` : `行程，${toClock(from)} 到 ${toClock(to)}`;
}

/** 有位置的時候照距離排，後面接這天其他的站；沒有就照行程的順序。 */
function candidates({ record, nearby = [] }) {
  const known = new Set(nearby.map(place => place.key));
  const steps = api.itinerary.steps(currentTrip.id, record.date).filter(step => !known.has(step.key));
  return [
    ...nearby.map(place => ({ key: place.key, sub: sourceText(place), right: distanceText(place.distance) })),
    ...steps.map(step => ({ key: step.key, sub: step.time ? `行程，${step.time}` : '行程', right: '' }))
  ];
}

export const placePage = {
  name: 'place',
  render: page => {
    const { record, accuracy } = page.parentState;
    return {
      header: pageHeader(page, '在哪裡花的'),
      look: 'tight',
      main: [
        api.clock.isUnlocked && accuracy && muted(`這次的位置誤差大約 ${Math.round(accuracy)} 公尺`),
        candidates(page.parentState).map(({ key, sub, right }) =>
          row(key, { sub, right, onclick: () => pick(page, key), look: key === record.stop ? 'chosen' : '' })
        ),
        page.parentState.nearby?.some(({ isFromGoogle }) => isFromGoogle) && mapsCredit(),
        button('都不是', () => pick(page, ''))
      ]
    };
  }
};
