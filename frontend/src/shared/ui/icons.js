import { svg } from '../lib/index.js';

const PATHS = {
  itinerary: [
    'M9 5h7a3.5 3.5 0 0 1 0 7H8a3.5 3.5 0 0 0 0 7h7',
    'M6.5 2.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z',
    'M17.5 16.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z'
  ],
  expenses: ['M4 6.5A2.5 2.5 0 0 1 6.5 4H17v3', 'M4 6.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H6.5', 'M16 13.5h.01'],
  split: ['M4 8h15', 'M15 4l4 4', 'M20 16H5', 'M9 20l-4-4'],
  purchases: ['M5 8h14l-1 12H6z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
  add: ['M12 5v14', 'M5 12h14'],
  settings: [
    'M4 8h7',
    'M17 8h3',
    'M14 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    'M4 17h3',
    'M13 17h7',
    'M10 14a3 3 0 1 1 0 6 3 3 0 0 1 0-6z'
  ],
  down: ['M6 9l6 6 6-6'],
  next: ['M9 5l7 7-7 7'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  pin: ['M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z', 'M12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z']
};

export const icon = (name, size = 24) =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: 'icon'
    },
    PATHS[name].map(d => svg('path', { d }))
  );
