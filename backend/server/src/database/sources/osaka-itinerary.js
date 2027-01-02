import { PLAN } from './osaka-layout.js';

const [TIME, LABEL, STAY, WAY, HOURS, MINUTES, INFO, MAP, NOTE, RAIN] = Array.from({ length: 10 }, (_, i) => i + 1);
const DAY = /^第\d+天 \((\d{2})\/(\d{2})/;
const STATION = /^(.+) \((?:[^)]*[站場])\)$/;
const RIDE = /^(地鐵|電車|公車)/;
const UNTIL_NIGHT = '逗留至該天結束';

const bareName = label => label.replace(/（[^（]*）$/, '');

/** 「下午 05:27」變成「17:27」。 */
function clockOf(text) {
  const found = /^(上午|下午) (\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!found) return '';
  const [, half, hour, minute] = found;
  return `${String((Number(hour) % 12) + (half === '下午' ? 12 : 0)).padStart(2, '0')}:${minute}`;
}

/** 去下一個地點要幾分鐘，沒寫就是 null。 */
function minutesOf(hours, minutes) {
  return hours || minutes ? (Number(hours) || 0) * 60 + (Number(minutes) || 0) : null;
}

/** 飯店是 home，車站和停車場是 via（路過，不用打勾也不用填花費），其他是 stop。 */
function kindOf(label, { hotels, station }) {
  if (hotels.includes(bareName(label))) return 'home';
  return station ? 'via' : 'stop';
}

function readStep(sheet, row, hotels) {
  const text = column => sheet.text(row, column).trim();
  const label = text(LABEL);
  const way = text(WAY);
  const station = STATION.exec(label);
  const next = STATION.exec(sheet.text(row + 1, LABEL).trim());
  return {
    time: clockOf(text(TIME)),
    label,
    name: station ? station[1] : label,
    kind: kindOf(label, { hotels, station }),
    stay: Number.parseFloat(text(STAY)) || 0,
    end: text(STAY) === UNTIL_NIGHT,
    way,
    min: minutesOf(text(HOURS), text(MINUTES)),
    note: text(NOTE),
    rain: text(RAIN),
    map: sheet.link(row, MAP),
    info: sheet.link(row, INFO),
    ...(label.includes('休息') && { rest: true }), // 趕時間的時候可以縮短
    ...(RIDE.test(way) && next && { to: next[1] })
  };
}

/** 一天一個區塊，區塊的第一列寫第幾天和日期。 */
export function readOsakaPlan(sheet) {
  if (!sheet) return [];
  const text = (row, column) => sheet.text(row, column).trim();
  const rows = Array.from({ length: sheet.lastRow }, (_, i) => i + 1);
  const hotels = rows.filter(row => text(row, STAY) === UNTIL_NIGHT).map(row => bareName(text(row, LABEL)));
  const days = [];
  for (const row of rows) {
    const day = DAY.exec(text(row, TIME));
    const label = text(row, LABEL);
    if (day) days.push({ date: `${PLAN.YEAR}-${day[1]}-${day[2]}`, steps: [] });
    else if (days.length && label && label !== '地點') days.at(-1).steps.push(readStep(sheet, row, hotels));
  }
  return days;
}

/** 看不到的「時刻表」分頁：那一天每一段車的所有班次。times 是「9:03 07 10|10:00 04」，過了半夜寫 24 點。 */
export function readOsakaRides(sheet) {
  if (!sheet) return [];
  return Array.from({ length: Math.max(0, sheet.lastRow - 1) }, (_, i) =>
    Array.from({ length: 7 }, (__, at) => sheet.text(i + 2, at + 1))
  )
    .filter(([date, , , , , , times]) => date && times)
    .map(([date, from, to, line, type, min, times]) => ({ date, from, to, line, type, min: Number(min) || 0, times }));
}
