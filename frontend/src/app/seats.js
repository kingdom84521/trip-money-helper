import { currentTrip } from '../entities/trip/index.js';
import { api } from '../shared/api/index.js';
import { repeat } from '../shared/lib/index.js';
import { keepPlace } from './resume.js';

const KEEP_EVERY_MS = 60_000;

/** 使用中一直保留位子。離開太久又滿了的話，要等到有空位才能再用，填到一半的內容會留著。 */
export function keepSeat(screen) {
  const keep = async () => {
    if (screen.current.entry.name === 'full') return;
    const trip = currentTrip.isOpen ? currentTrip.info : null;
    if ((await api.seats.take(trip)) || screen.current.entry.name === 'full') return;
    keepPlace(screen);
    screen.reset('full', { id: trip.id, isInterrupted: true });
  };
  if (currentTrip.isOpen && !api.seats.isHeldFor(currentTrip.info)) keep(); // 重新整理的時候還沒問過
  repeat(keep, KEEP_EVERY_MS);
}
