const MS_PER_DAY = 86_400_000;
const SERIAL_START = Date.UTC(1899, 11, 30); // 試算表的日期是從這天開始算第幾天

const isoOf = (y, m, d) => [y, m.padStart(2, '0'), d.padStart(2, '0')].join('-');

/** 要寫進試算表的日期。直接寫文字的話，試算表不會當作日期。 */
export class Day {
  constructor(iso) {
    this.iso = iso;
    this.serial = (Date.parse(`${iso}T00:00:00Z`) - SERIAL_START) / MS_PER_DAY;
  }
}

/** 日期那一欄的內容變成 2027-02-21，看不懂就是空的。 */
export function readDay(value) {
  if (typeof value === 'number') return new Date(SERIAL_START + Math.floor(value) * MS_PER_DAY).toISOString().slice(0, 10);
  const found = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value).trim());
  return found ? isoOf(...found.slice(1)) : '';
}

/** 時間那一欄的內容變成 09:30，看不懂就是空的。 */
export function readTime(value) {
  if (typeof value === 'number') {
    const minutes = Math.round((value % 1) * 1440) % 1440;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  const found = /^(\d{1,2}):(\d{2})/.exec(String(value).trim());
  return found ? `${found[1].padStart(2, '0')}:${found[2]}` : '';
}

/** 2027-02-21 變成 2027/2/21。 */
export const slashed = iso => iso.split('-').map(Number).join('/');
