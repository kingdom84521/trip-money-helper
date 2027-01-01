import { readDay, readTime } from '../../sheets/day.js';
import { HEADERS, TAB } from './new-trip-layout.js';

const STATION = /^(.+) \((?:[^)]*[站場])\)$/;
const REST = /休息/; // 趕時間的時候可以縮短
const RIDE = /^(地鐵|電車|公車)/;

const textOf = value => String(value).trim();

function stepOf(table, row) {
  const label = textOf(row['地點']);
  const station = STATION.exec(label);
  return {
    time: readTime(row['時間']),
    label,
    name: station ? station[1] : label,
    kind: station ? 'via' : 'stop',
    stay: Number(row['待幾小時']) || 0,
    way: textOf(row['怎麼去下一站']),
    min: row['要幾分鐘'] === '' ? null : Number(row['要幾分鐘']) || 0,
    note: textOf(row['備註']),
    rain: textOf(row['雨天備案']),
    map: table.link(row.row, '地圖'),
    info: table.link(row.row, '查班次'),
    ...(REST.test(label) && { rest: true })
  };
}

/** 每天經過的每一個點。回傳 [{ date, steps }]，照日期排。 */
export function readPlan(table) {
  const days = new Map();
  for (const row of table.rows) {
    const date = readDay(row['日期']);
    if (!date || !textOf(row['地點'])) continue;
    const steps = days.get(date) ?? [];
    const step = stepOf(table, row);
    const last = steps.at(-1);
    if (last?.kind === 'via' && step.kind === 'via' && RIDE.test(last.way)) last.to = step.name;
    days.set(date, [...steps, step]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, steps]) => ({ date, steps }));
}

/** 行程會搭到的每一段車，那一天的所有班次。 */
export const readRides = table =>
  table.rows
    .filter(row => readDay(row['日期']) && /^\d+:\d/.test(textOf(row['出發時間'])))
    .map(row => ({
      date: readDay(row['日期']),
      from: textOf(row['起站']),
      to: textOf(row['終站']),
      line: textOf(row['路線']),
      type: textOf(row['車種']),
      min: Number(row['搭幾分鐘']) || 0,
      times: textOf(row['出發時間'])
    }));

/** 「只有我」的團的行程分頁，欄位要一樣才能沿用。 */
export function planTab(workbook) {
  const own = workbook.sheet(TAB.OWN_PLAN);
  if (workbook.has(TAB.PLAN) || !own) return TAB.PLAN;
  const names = Array.from({ length: own.width }, (_, i) => own.text(1, i + 1));
  return HEADERS[TAB.PLAN].every(header => names.includes(header)) ? TAB.OWN_PLAN : TAB.PLAN;
}
