const WEEKDAYS = '日一二三四五六';
const SHEET_EPOCH_OFFSET_DAYS = 25569; // 試算表的日期從 1899-12-30 開始算，跟 1970-01-01 差這麼多天
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;

const pad = n => String(n).padStart(2, '0');

export const toDateText = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const minutesOfDay = date => date.getHours() * 60 + date.getMinutes();

export function toMinutes(clock) {
  const match = /^(\d+):(\d+)$/.exec(clock || '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function toClock(minutes) {
  const whole = Math.round(minutes); // 先四捨五入，59.6 分才會進到下一個小時
  return `${pad(Math.floor(whole / 60) % 24)}:${pad(whole % 60)}`;
}

/** 「2027-02-23」變成「2/23」。 */
export const shortDate = date => date.slice(5).split('-').map(Number).join('/');

export function weekdayOf(date) {
  const [year, month, day] = date.split('-').map(Number);
  return WEEKDAYS[new Date(year, month - 1, day).getDay()];
}

/** 「2027-02-23」變成「2/23（二）」。 */
export const longDate = date => `${shortDate(date)}（${weekdayOf(date)}）`;

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} 分鐘`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} 小時${rest ? ` ${rest} 分鐘` : ''}`;
}

export const isDateText = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
export const dateTextToSerial = text => Date.parse(text) / MS_PER_DAY + SHEET_EPOCH_OFFSET_DAYS;

/** 試算表讀回來的日期可能是天數，也可能是文字。 */
export function parseSheetDate(value) {
  if (typeof value === 'number') {
    return new Date(Math.round((Math.floor(value) - SHEET_EPOCH_OFFSET_DAYS) * MS_PER_DAY)).toISOString().slice(0, 10);
  }
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value).trim());
  return match ? `${match[1]}-${pad(match[2])}-${pad(match[3])}` : '';
}

/** 試算表的時間是一天的幾分之幾，也可能是文字。 */
export function parseSheetTime(value) {
  if (typeof value === 'number') return toClock(Math.round((value % 1) * MINUTES_PER_DAY));
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value).trim());
  return match ? `${pad(match[1])}:${match[2]}` : '';
}
