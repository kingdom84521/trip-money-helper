import { RequestError } from '../../errors.js';

/** 一筆一列，中間沒有空的：加在最後面，拿掉一筆就刪掉那一列，下面的往上移。 */
export class PackedRows {
  #firstRow;

  constructor(firstRow) {
    this.#firstRow = firstRow;
  }

  next(taken) {
    return Math.max(this.#firstRow - 1, ...taken) + 1;
  }

  clear(sheet, row) {
    sheet.deleteRow(row);
  }

  /** 拿掉 removed 這幾列之後，原本在 row 的到哪裡去了。 */
  moved(row, removed) {
    return row - removed.filter(each => each < row).length;
  }
}

/** 每一列都先做好格式和公式，只能清空，不能刪。新的一筆放在最上面的空格。 */
export class FixedRows {
  #firstRow;
  #blank;
  #lastRow;
  #full;

  /** blank 是 [[從哪一欄開始, [清空之後的內容]]]。 */
  constructor(firstRow, blank, { lastRow = Infinity, full = '試算表的列用完了，請跟管理試算表的人說。' } = {}) {
    this.#firstRow = firstRow;
    this.#blank = blank;
    this.#lastRow = lastRow;
    this.#full = full;
  }

  next(taken, rowCount) {
    for (let row = this.#firstRow; row <= Math.min(rowCount, this.#lastRow); row++) if (!taken.includes(row)) return row;
    throw new RequestError(this.#full);
  }

  clear(sheet, row) {
    this.#blank.forEach(([column, contents]) => sheet.write(row, column, contents));
  }

  moved(row) {
    return row;
  }
}
