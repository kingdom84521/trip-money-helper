const EMPTY = Object.freeze({ value: '', text: '', link: '' });
const VALUE_ONLY = 'userEnteredValue';
const WITH_DATE_FORMAT = 'userEnteredValue,userEnteredFormat.numberFormat';
const DATE_FORMAT = { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' } };

const isDay = content => content?.serial !== undefined;
const isBlank = ({ value }) => value === '' || value === false;

function cellOf(content) {
  if (isDay(content)) return { value: content.serial, text: content.iso, link: '' };
  return { value: content, text: String(content), link: '' };
}

// 文字一律用 stringValue 寫，試算表才不會當成公式或日期
function requestValue(content) {
  if (isDay(content)) return { userEnteredValue: { numberValue: content.serial }, userEnteredFormat: DATE_FORMAT };
  if (content === '') return {};
  const kind = { number: 'numberValue', boolean: 'boolValue', string: 'stringValue' }[typeof content];
  return { userEnteredValue: { [kind]: content } };
}

/** 一個分頁在記憶體裡的樣子。列和欄都從 1 開始。改了什麼會記下來，最後由 Workbook 一次寫回去。 */
export class Sheet {
  #id;
  #rows;
  #rowCount;
  #record;

  constructor({ id, title, rowCount, rows = [] }, record) {
    this.title = title;
    this.#id = id;
    this.#rows = rows;
    this.#rowCount = rowCount;
    this.#record = record;
  }

  get rowCount() {
    return this.#rowCount;
  }

  /** 最後一個有內容的列，沒有就是 0。 */
  get lastRow() {
    return this.#rows.findLastIndex(row => row?.some(cell => cell && cell.value !== '')) + 1;
  }

  get width() {
    return Math.max(0, ...this.#rows.map(row => row?.length || 0));
  }

  value(row, column) {
    return this.#cell(row, column).value;
  }

  /** 畫面上看到的文字。 */
  text(row, column) {
    return this.#cell(row, column).text;
  }

  link(row, column) {
    const { link, text } = this.#cell(row, column);
    return link || (/^https?:\/\//.test(text) ? text : '');
  }

  values(row, column, width) {
    return Array.from({ length: width }, (_, i) => this.value(row, column + i));
  }

  /** 沒打勾的格子不算有內容。 */
  isBlankRow(row) {
    return !this.#rows[row - 1]?.some(cell => cell && !isBlank(cell));
  }

  /** 從這一格開始往右寫。 */
  write(row, column, contents) {
    if (row > this.#rowCount) this.#grow(row - this.#rowCount);
    const line = (this.#rows[row - 1] ??= []);
    contents.forEach((content, i) => {
      line[column - 1 + i] = cellOf(content);
    });
    this.#record({
      updateCells: {
        start: { sheetId: this.#id, rowIndex: row - 1, columnIndex: column - 1 },
        rows: [{ values: contents.map(requestValue) }],
        fields: contents.some(isDay) ? WITH_DATE_FORMAT : VALUE_ONLY
      }
    });
  }

  clear(row, column, width) {
    this.write(row, column, new Array(width).fill(''));
  }

  deleteRow(row) {
    this.#rows.splice(row - 1, 1);
    this.#rowCount--;
    this.#record({
      deleteDimension: { range: { sheetId: this.#id, dimension: 'ROWS', startIndex: row - 1, endIndex: row } }
    });
  }

  #grow(length) {
    this.#rowCount += length;
    this.#record({ appendDimension: { sheetId: this.#id, dimension: 'ROWS', length } });
  }

  #cell(row, column) {
    return this.#rows[row - 1]?.[column - 1] ?? EMPTY;
  }
}
