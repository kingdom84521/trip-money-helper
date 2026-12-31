import { currentTrip } from '../../../../entities/trip/index.js';
import { restoreBox } from '../../../../features/connect-google/index.js';
import { openTrip } from '../../../../features/open-trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { actions, button, pageHeader, tag } from '../../../../shared/ui/index.js';

function describe(trip) {
  if (!trip.isLoaded) return '';
  const who = trip.solo ? '只有我' : `${trip.members.length} 個人`;
  return trip.spent ? `${who}，我花了 ${trip.spent}` : who;
}

const tripCard = (page, trip) =>
  h(
    'button',
    {
      type: 'button',
      class: `box trip${trip.id === currentTrip.id ? ' chosen' : ''}`,
      disabled: page.isBusy,
      onclick: () => openTrip(page, trip.id)
    },
    h(
      'span',
      { class: 'line' },
      h('b', {}, trip.title || '還沒讀到名稱的旅行'),
      trip.waiting > 0 && tag(`${trip.waiting} 筆待認領`, { isHot: true })
    ),
    h('span', { class: 'muted' }, describe(trip))
  );

/** 我的團：換一團、加入別人的、開新的。 */
export const tripsPage = {
  name: 'trips',
  isLive: true,
  onShow: () => api.account.prepare(),
  render: page => {
    const trips = api.trips.query.list();
    return {
      header: pageHeader(page, '我的團', { canGoBack: Boolean(page.parentState) }),
      main: [trips.length === 0 && restoreBox(page), trips.map(trip => tripCard(page, trip))],
      footer: actions(
        button('加入別人的團', () => page.open('join-trip'), { kind: 'back' }),
        button('開新的團', () => page.open('new-trip'), { kind: 'go' })
      )
    };
  }
};
