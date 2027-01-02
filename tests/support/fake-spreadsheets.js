import { calculate } from './formulas.js';

/** 假的 Google 試算表：只做後端會用到的讀取和 batchUpdate，寫進去的規則跟真的一樣（全部成功或全部不做）。 */
const SERIAL_START = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;

const serialOf = iso => (Date.parse(`${iso}T00:00:00Z`) - SERIAL_START) / MS_PER_DAY;
const isoOf = serial => new Date(SERIAL_START + serial * MS_PER_DAY).toISOString().slice(0, 10);
const slashedDate = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;

/** 跟在試算表打字一樣：像日期的變成日期，單引號開頭的是文字。 */
function typed(input) {
  if (typeof input !== 'string') return { value: input };
  if (input.startsWith("'")) return { value: input.slice(1) };
  const found = slashedDate.exec(input);
  if (!found) return { value: input };
  const [, year, month, day] = found;
  return { value: serialOf([year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')), isDate: true };
}

function shown({ value = '', isDate, text }) {
  if (text !== undefined) return text;
  if (isDate) return isoOf(value).split('-').map(Number).join('/');
  return typeof value === 'boolean' ? String(value).toUpperCase() : String(value);
}

const kindOf = { number: 'numberValue', boolean: 'boolValue', string: 'stringValue' };

function toApi(cell) {
  if (!cell || cell.value === '' || cell.value === undefined) return cell?.link ? { hyperlink: cell.link } : {};
  return {
    effectiveValue: { [kindOf[typeof cell.value]]: cell.value },
    formattedValue: shown(cell),
    ...(cell.link && { hyperlink: cell.link })
  };
}

const columnNumber = letters => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);

export class FakeSheet {
  constructor(title, { id = Math.floor(Math.random() * 1e9), rowCount = 1000, hidden = false } = {}) {
    Object.assign(this, { title, id, rowCount, hidden, rows: [] });
  }

  /** 測試用來看和改內容，列和欄從 1 開始。看到的是公式算出來的結果。 */
  get(row, column) {
    const cell = this.#shown(this.rows[row - 1]?.[column - 1]);
    return cell?.isDate && cell.value !== '' ? isoOf(cell.value) : (cell?.value ?? '');
  }

  /** 有公式的格子換成算出來的。 */
  #shown(cell) {
    if (!cell?.formula) return cell;
    const sheetOf = title => this.file.sheets.find(sheet => sheet.title === title);
    const value = calculate(cell.formula, {
      read: (title, row, column) => sheetOf(title).rows[row - 1]?.[column - 1]?.value ?? null,
      readColumn: (title, column) => Array.from(sheetOf(title).rows, row => row?.[column - 1]?.value ?? null)
    });
    return { ...cell, value: value ?? '' };
  }

  get shownRows() {
    return Array.from(this.rows, row => Array.from(row ?? [], cell => this.#shown(cell)));
  }

  type(row, column, ...contents) {
    contents.forEach((content, i) => this.put(row - 1, column - 1 + i, typed(content)));
  }

  /** 照給 AI 的說明，照欄位名稱填一列。沒有寫到的欄位空著。 */
  typeRecord(row, record) {
    Object.entries(record).forEach(([header, content]) => this.type(row, this.column(header), content));
  }

  /** 從第幾列開始，一次填好幾列。 */
  fill(row, lines) {
    lines.forEach((line, i) => this.type(row + i, 1, ...line));
  }

  put(row, column, cell) {
    if (row >= this.rowCount) throw new Error('超過最後一列');
    (this.rows[row] ??= [])[column] = cell;
  }

  get lastRow() {
    return this.shownRows.findLastIndex(row => row?.some(cell => cell && cell.value !== '' && cell.value !== undefined)) + 1;
  }

  get texts() {
    return this.shownRows.flatMap(row => row.map(cell => shown(cell || {})));
  }

  column(name) {
    return this.rows[0].findIndex(cell => cell?.value === name) + 1;
  }

  read(area) {
    const isHeader = area === '1:1';
    const [, from, fromRow, to, toRow] = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(area) || [];
    const [startColumn, startRow] = from ? [columnNumber(from) - 1, Number(fromRow) - 1] : [0, 0];
    const rows = this.shownRows.slice(startRow, to ? Number(toRow) : isHeader ? 1 : undefined);
    const rowData = Array.from(rows, row => ({
      values: Array.from((row || []).slice(startColumn, to ? columnNumber(to) : undefined), toApi)
    }));
    return { startRow, startColumn, rowData };
  }
}

export class FakeSpreadsheets {
  files = new Map();
  log = [];
  /** 下一次寫入要怎麼壞：'before' 是沒寫進去，'after' 是寫進去了但是沒收到回答。 */
  breakNextWrite = '';

  add(id, title, sheets = []) {
    const file = { title, sheets, metadata: [] };
    sheets.forEach(sheet => Object.assign(sheet, { file }));
    this.files.set(id, file);
    return file;
  }

  handles(url) {
    return url.startsWith('https://sheets.test/');
  }

  async handle(url, { method = 'GET', body } = {}) {
    const { pathname, searchParams } = new URL(url);
    const [id, action] = pathname.slice(1).split(':');
    const file = this.files.get(id);
    this.log.push(action ? 'write' : 'read');
    if (!file) return new Response('{}', { status: 404 });
    if (method === 'POST') return this.#write(file, JSON.parse(body).requests);
    return this.#read(file, searchParams);
  }

  #read(file, query) {
    const ranges = query.getAll('ranges');
    const properties = ({ id: sheetId, title, rowCount }) => ({ sheetId, title, gridProperties: { rowCount } });
    if (!ranges.length) return Response.json({ sheets: file.sheets.map(sheet => ({ properties: properties(sheet) })) });
    const wanted = ranges.map(range => /^'(.+)'(?:!(.+))?$/.exec(range));
    const sheets = wanted.map(([, title, area]) => ({ sheet: file.sheets.find(each => each.title === title), area }));
    if (sheets.some(({ sheet }) => !sheet)) return Response.json({ error: 'Unable to parse range' }, { status: 400 });
    return Response.json({
      properties: { title: file.title },
      developerMetadata: file.metadata,
      sheets: sheets.map(({ sheet, area = '' }) => ({ properties: properties(sheet), data: [sheet.read(area)] }))
    });
  }

  #write(file, requests) {
    const how = this.breakNextWrite;
    this.breakNextWrite = '';
    if (how === 'before') throw new Error('連不上');
    const backup = structuredClone(
      file.sheets.map(({ title, id, rowCount, hidden, rows }) => ({ title, id, rowCount, hidden, rows }))
    );
    try {
      requests.forEach(request => this.#apply(file, request));
    } catch (error) {
      file.sheets = backup.map(({ rows, title, ...details }) => Object.assign(new FakeSheet(title, details), { rows, file }));
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (how === 'after') throw new Error('連不上');
    return Response.json({});
  }

  #apply(file, request) {
    const [[kind, details]] = Object.entries(request);
    const sheetOf = id => {
      const sheet = file.sheets.find(each => each.id === id);
      if (!sheet) throw new Error(`沒有這個分頁 ${id}`);
      return sheet;
    };
    const actions = {
      addSheet: ({ properties: { sheetId, title, hidden, gridProperties } }) => {
        if (file.sheets.some(sheet => sheet.title === title || sheet.id === sheetId)) throw new Error('已經有這個分頁');
        const sheet = new FakeSheet(title, { id: sheetId, rowCount: gridProperties.rowCount, hidden });
        file.sheets.push(Object.assign(sheet, { file }));
      },
      updateCells: ({ start, rows, fields }) => this.#updateCells(sheetOf(start.sheetId), { start, rows, fields }),
      deleteDimension: ({ range }) => {
        const sheet = sheetOf(range.sheetId);
        sheet.rows.splice(range.startIndex, range.endIndex - range.startIndex);
        sheet.rowCount -= range.endIndex - range.startIndex;
      },
      appendDimension: ({ sheetId, length }) => {
        sheetOf(sheetId).rowCount += length;
      },
      createDeveloperMetadata: ({ developerMetadata }) => file.metadata.push(developerMetadata),
      updateDeveloperMetadata: ({ developerMetadata }) => Object.assign(file.metadata[0], developerMetadata),
      updateDimensionProperties: ({ range }) => sheetOf(range.sheetId),
      setDataValidation: ({ range }) => sheetOf(range.sheetId),
      repeatCell: ({ range }) => sheetOf(range.sheetId)
    };
    if (!actions[kind]) throw new Error(`不認得 ${kind}`);
    actions[kind](details);
  }

  #updateCells(sheet, { start, rows, fields }) {
    if (!fields.includes('userEnteredValue')) return;
    rows.forEach(({ values }, i) =>
      values.forEach((cell, j) => {
        const entered = cell.userEnteredValue || {};
        const isRate = entered.formulaValue?.includes('GOOGLEFINANCE');
        const formula = isRate ? undefined : entered.formulaValue;
        const value = isRate ? 0.2 : (Object.values(entered)[0] ?? '');
        const isDate = cell.userEnteredFormat?.numberFormat?.type === 'DATE';
        sheet.put(start.rowIndex + i, (start.columnIndex || 0) + j, { value, isDate, ...(formula && { formula }) });
      })
    );
  }
}
