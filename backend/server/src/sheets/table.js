import { RequestError } from '../errors.js';

/** 第一列是欄位名稱的分頁。用名稱找欄位，所以欄位可以換順序，也可以自己多加。 */
export class Table {
  #sheet;
  #names;

  constructor(sheet, headers) {
    this.#sheet = sheet;
    this.#names = Array.from({ length: sheet.width }, (_, i) => String(sheet.value(1, i + 1)));
    headers.forEach(header => this.columnOf(header));
  }

  /** 每一列變成 { 欄位名稱: 內容, row: 第幾列 }。 */
  get rows() {
    return Array.from({ length: Math.max(0, this.#sheet.lastRow - 1) }, (_, i) => {
      const row = i + 2;
      return { ...Object.fromEntries(this.#names.map((name, at) => [name, this.#sheet.value(row, at + 1)])), row };
    });
  }

  get lastRow() {
    return this.#sheet.lastRow;
  }

  link(row, header) {
    return this.#sheet.link(row, this.columnOf(header)) || String(this.#sheet.value(row, this.columnOf(header))).trim();
  }

  /** 改一列裡的幾欄。contents 是 { 欄位名稱: 內容 }。 */
  set(row, contents) {
    this.#sheet.writeCells(
      row,
      Object.entries(contents).map(([header, content]) => [this.columnOf(header), content])
    );
  }

  remove(row) {
    this.#sheet.deleteRow(row);
  }

  /** 第幾欄，從 1 開始。 */
  columnOf(header) {
    const at = this.#names.indexOf(header) + 1;
    if (!at) throw new RequestError(`「${this.#sheet.title}」第一列找不到「${header}」，請把欄位名稱改回來。`);
    return at;
  }
}
