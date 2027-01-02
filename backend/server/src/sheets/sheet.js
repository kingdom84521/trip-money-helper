const EMPTY = Object.freeze({ value: '', text: '', link: '' });
const VALUE_ONLY = 'userEnteredValue';
const WITH_DATE_FORMAT = 'userEnteredValue,userEnteredFormat.numberFormat';
const DATE_FORMAT = { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' } };

const isDay = content => content?.serial !== undefined;
const isFormula = content => content?.formula !== undefined;
const isShownAsDate = content => isDay(content) || content?.isDate === true;
const isBlank = ({ value }) => value === '' || value === false;

function cellOf(content) {
  if (isFormula(content)) return { value: content.formula, text: '', link: '' }; // 算出來是多少，下次讀才知道
  if (isDay(content)) return { value: content.serial, text: content.iso, link: '' };
  return { value: content, text: String(content), link: '' };
}

// 文字一律用 stringValue 寫，試算表才不會當成公式或日期
function requestValue(content) {
  if (isFormula(content))
    return { userEnteredValue: { formulaValue: content.formula }, ...(content.isDate && { userEnteredFormat: DATE_FORMAT }) };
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
    return Math.max(0, ...Array.from(this.#rows, row => row?.length || 0)); // 中間可能有沒讀進來的列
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
        fields: contents.some(isShownAsDate) ? WITH_DATE_FORMAT : VALUE_ONLY
      }
    });
  }

  /** 寫同一列的好幾格，cells 是 [[第幾欄, 內容]]。相連的一起寫；日期要帶格式，所以分開，才不會動到旁邊的格式。 */
  writeCells(row, cells) {
    const runs = [];
    for (const [column, content] of cells.toSorted(([a], [b]) => a - b)) {
      const last = runs.at(-1);
      const isNext = last && last.column + last.contents.length === column && last.isDate === isShownAsDate(content);
      if (isNext) last.contents.push(content);
      else runs.push({ column, contents: [content], isDate: isShownAsDate(content) });
    }
    runs.forEach(({ column, contents }) => this.write(row, column, contents));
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
