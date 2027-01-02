import { ApiError, ErrorKind } from '../../../common/api-error.js';
import {
  BACKUP_COLUMN,
  columnLetter,
  ID_COLUMN,
  isSameCell,
  markTab,
  randomSheetId,
  tabRange,
  toCell,
  uniqueTitle,
  updateMark
} from './sheet-cells.js';
import { LOOK_VERSION, styleTab } from './sheet-styles.js';

const EXTRA_ROWS = 200;
const DEFAULT_HEIGHT = 1000;
const FIRST_SHEET = 0;
const UNCHECKED_COLUMNS = [BACKUP_COLUMN, '匯率'];

const headerCell = name => ({ userEnteredValue: { stringValue: name } });

/**
 * 一個分頁的內容。page 是 { about, title, headers, lines, always, check, bring, read, unit }：
 *   lines 每一列是 { id, cells: { 欄位: 內容 }, after }，after 是新的一列要插在哪一列下面。
 *   check 是整頁都從別的紀錄算出來，每次都要跟試算表對；bring 收回備份；read 是只讀不寫。
 * 一列用「網站代號」認出是哪一筆，所以可以排序、換欄位順序、自己加欄位。只改內容有變的那幾列。
 */
class TabSync {
  constructor({ sheets, file, tab, page, previous, removed }) {
    Object.assign(this, { sheets, file, page, removed });
    this.tab = tab;
    this.rows = tab.rows;
    this.names = (tab.rows[0] || []).map(String);
    this.previous = previous.sent || {};
    this.knownHeaders = previous.headers || [];
    this.sent = {};
  }

  get idColumn() {
    return this.names.indexOf(ID_COLUMN);
  }

  get backupColumn() {
    return this.names.indexOf(BACKUP_COLUMN);
  }

  async run(isLoaded) {
    this.#checkColumns();
    const added = await this.#addNewColumns();
    if (this.tab.about.look !== LOOK_VERSION || added) await this.#dress();
    this.#bringBack();
    this.rowOf = this.#indexRows();
    if (this.page.read) this.page.read(this.names, this.rows.slice(1));
    const lines = this.page.lines();
    await this.#insertGaps(lines);
    await this.#write(lines);
    await this.#deleteExtra(isLoaded);
    return { sheet: this.tab.sheet, sent: this.sent, headers: this.page.headers };
  }

  #change(requests) {
    return this.sheets.change(this.file, requests);
  }

  async #dress() {
    this.tab.about = { ...this.tab.about, look: LOOK_VERSION };
    await this.#change([...styleTab(this.tab, this.names, this.page.unit), updateMark(this.tab.sheet, this.tab.about)]);
  }

  #checkColumns() {
    if (this.idColumn >= 0 && (!this.page.bring || this.backupColumn >= 0)) return;
    throw new ApiError(
      ErrorKind.REJECTED,
      `試算表「${this.tab.title}」分頁的「${ID_COLUMN}」或「${BACKUP_COLUMN}」欄不見了，請把它復原。`
    );
  }

  /** 網站更新後多出來的欄位，插在原本順序的前一欄後面。加過一次就記著，自己刪掉的不會再加回來。 */
  async #addNewColumns() {
    const { headers } = this.page;
    const added = headers.filter(name => !this.names.includes(name) && !this.knownHeaders.includes(name));
    if (!added.length) return false;
    await this.#change(added.flatMap(name => this.#insertColumn(name)));
    return true;
  }

  #insertColumn(name) {
    const { headers } = this.page;
    const before = headers
      .slice(0, headers.indexOf(name))
      .filter(other => this.names.includes(other))
      .pop();
    const at = before ? this.names.indexOf(before) + 1 : this.names.length;
    const sheetId = this.tab.sheet;
    this.names.splice(at, 0, name);
    this.rows.forEach((row, index) => {
      while (row.length < at) row.push('');
      row.splice(at, 0, index ? '' : name);
    });
    return [
      {
        insertDimension: { range: { sheetId, dimension: 'COLUMNS', startIndex: at, endIndex: at + 1 }, inheritFromBefore: at > 0 }
      },
      {
        updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: at },
          fields: 'userEnteredValue',
          rows: [{ values: [headerCell(name)] }]
        }
      }
    ];
  }

  #bringBack() {
    if (!this.page.bring) return;
    this.page.bring(this.sheets.backupsIn(this.tab, id => this.removed.includes(id)));
  }

  #indexRows() {
    const index = {};
    this.rows.forEach((row, i) => {
      if (i && row[this.idColumn]) index[row[this.idColumn]] = i + 1;
    });
    return index;
  }

  /** 要緊接在某一列下面的，先插入空白的一列。 */
  async #insertGaps(lines) {
    const isNew = line => line.after && !this.rowOf[line.id] && this.previous[line.id] === undefined;
    const gaps = lines.filter(isNew).flatMap(line => {
      const at = this.rowOf[line.after];
      if (!at) return [];
      Object.keys(this.rowOf).forEach(id => {
        if (this.rowOf[id] > at) this.rowOf[id]++;
      });
      this.rowOf[line.id] = at + 1;
      this.rows.splice(at, 0, []);
      this.tab.height++;
      const range = { sheetId: this.tab.sheet, dimension: 'ROWS', startIndex: at, endIndex: at + 1 };
      return [{ insertDimension: { range, inheritFromBefore: true } }];
    });
    if (gaps.length) await this.#change(gaps);
  }

  async #write(lines) {
    let last = Math.max(1, this.rows.length);
    const writes = lines.flatMap(line => {
      const content = JSON.stringify(line.cells);
      const isUnchanged = this.previous[line.id] === content && !this.#isOutdated(line);
      this.sent[line.id] = content;
      if (isUnchanged || this.#wasJustBroughtBack(line)) return [];
      const row = this.rowOf[line.id] || ++last;
      return this.#cellsOf(line, row);
    });
    if (last > this.tab.height) {
      const length = last - this.tab.height + EXTRA_ROWS;
      await this.#change([{ appendDimension: { sheetId: this.tab.sheet, dimension: 'ROWS', length } }]);
    }
    if (writes.length) await this.sheets.write(this.file, writes);
  }

  #cellsOf(line, row) {
    const cells = { ...line.cells, [ID_COLUMN]: line.id };
    return this.names.flatMap((name, index) =>
      name in cells ? [{ range: `${tabRange(this.tab.title)}${columnLetter(index)}${row}`, values: [[toCell(cells[name])]] }] : []
    );
  }

  /** 算出來的內容要跟試算表再對一次，因為別支手機可能寫過，之後又換回來。 */
  #isOutdated(line) {
    const row = this.rowOf[line.id];
    if (!this.page.check || line.cells[BACKUP_COLUMN] || !row) return false;
    return this.names.some(
      (name, index) =>
        name in line.cells && !UNCHECKED_COLUMNS.includes(name) && !isSameCell(this.rows[row - 1][index], line.cells[name])
    );
  }

  #wasJustBroughtBack(line) {
    const row = this.rowOf[line.id];
    const backup = line.cells[BACKUP_COLUMN];
    return this.previous[line.id] === undefined && row && backup && this.rows[row - 1][this.backupColumn] === backup;
  }

  /** 刪掉的、換到別團的、團裡已經沒有的。團裡的資料還沒讀到的時候，跟團有關的先不刪。 */
  async #deleteExtra(isLoaded) {
    if (this.page.read) return;
    const missing = Object.keys(this.previous).filter(id => !(id in this.sent) && (isLoaded || !id.startsWith('g:')));
    const rows = [...new Set([...this.removed, ...missing])].map(id => this.rowOf[id]).filter(Boolean);
    if (!rows.length) return;
    const fromBottom = rows.sort((a, b) => b - a);
    const sheetId = this.tab.sheet;
    await this.#change(
      fromBottom.map(row => ({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }))
    );
  }
}

export class TabWriter {
  #sheets;

  constructor(sheets) {
    this.#sheets = sheets;
  }

  /** 把一頁同步到試算表。回傳這次寫了什麼，下次用來比對；還沒有東西就不建分頁，回傳 null。 */
  async sync({ file, tabs, page, previous = {}, removed, isLoaded }) {
    const exists = tabs.some(tab => tab.about?.id === page.about.id);
    if (!exists && !page.always && !page.lines().length) return null;
    const tab = await this.#prepare(file, tabs, page);
    return new TabSync({ sheets: this.#sheets, file, tab, page, previous, removed }).run(isLoaded);
  }

  /** 找這一頁，沒有就建一個。 */
  async #prepare(file, tabs, page) {
    const found = tabs.find(tab => tab.about?.id === page.about.id);
    if (found) return Object.assign(found, { rows: found.rows || (await this.#sheets.rows(file, found)) });
    this.#sheets.forget(file); // 要多一個分頁，下次重新問
    const headers = [...page.headers, ID_COLUMN, ...(page.bring ? [BACKUP_COLUMN] : [])];
    const blank = await this.#findBlank(file, tabs);
    const title = uniqueTitle(tabs, page.title);
    const tab = {
      sheet: blank?.sheet ?? randomSheetId(),
      height: blank?.height ?? DEFAULT_HEIGHT,
      title,
      about: { ...page.about, look: LOOK_VERSION },
      rows: [headers]
    };
    await this.#sheets.change(file, [...this.#creation(tab, headers, Boolean(blank)), ...styleTab(tab, headers, page.unit)]);
    if (blank) return Object.assign(blank, tab);
    tabs.push(tab);
    return tab;
  }

  /** 剛建立的試算表有一個空白的分頁，直接拿來用。 */
  async #findBlank(file, tabs) {
    const first = tabs.find(tab => tab.sheet === FIRST_SHEET && !tab.about);
    return first && !(await this.#sheets.rows(file, first)).length ? first : null;
  }

  #creation({ sheet: sheetId, title, about }, headers, isExisting) {
    const properties = { sheetId, title, gridProperties: { frozenRowCount: 1 } };
    return [
      isExisting
        ? { updateSheetProperties: { properties, fields: 'title,gridProperties.frozenRowCount' } }
        : { addSheet: { properties } },
      markTab(sheetId, about),
      {
        updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: 0 },
          fields: 'userEnteredValue',
          rows: [{ values: headers.map(headerCell) }]
        }
      },
      {
        updateDimensionProperties: {
          range: { sheetId, dimension: 'COLUMNS', startIndex: headers.indexOf(ID_COLUMN), endIndex: headers.length },
          properties: { hiddenByUser: true },
          fields: 'hiddenByUser'
        }
      }
    ];
  }
}
