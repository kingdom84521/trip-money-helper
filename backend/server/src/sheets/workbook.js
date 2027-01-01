import { Sheet } from './sheet.js';

export const MARK_KEY = 'trip-money-helper';

/**
 * 一份試算表在記憶體裡的樣子。讀一次全部拿到，改的時候先改記憶體，最後一次寫回去，所以不會只寫一半。
 * 每次寫入都順便留下那一次的代號，斷線的時候下次讀取就知道有沒有寫進去。
 */
export class Workbook {
  #sheets;
  #edits = [];
  #hasMark;
  #version = 0;

  /** sheets 是 [{ id, title, rowCount, rows }]，mark 是上一次寫入的代號，沒有寫過就是 null。 */
  constructor({ title, sheets, mark = null }) {
    this.title = title;
    this.mark = mark;
    this.#hasMark = mark !== null;
    this.#sheets = new Map(sheets.map(sheet => [sheet.title, new Sheet(sheet, edit => this.#record(edit))]));
  }

  /** 改一次就不一樣，用來知道算過的還能不能用。 */
  get version() {
    return this.#version;
  }

  get isChanged() {
    return this.#edits.length > 0;
  }

  has(title) {
    return this.#sheets.has(title);
  }

  /** 沒有這個分頁就是 null。 */
  sheet(title) {
    return this.#sheets.get(title) ?? null;
  }

  /** 這次要寫回去的內容，拿了就清掉。 */
  takeEdits(mark) {
    const edits = [...this.#edits, this.#markRequest(mark)];
    this.#edits.length = 0;
    this.#hasMark = true;
    this.mark = mark;
    return edits;
  }

  #record(edit) {
    this.#edits.push(edit);
    this.#version++;
  }

  #markRequest(mark) {
    if (this.#hasMark)
      return {
        updateDeveloperMetadata: {
          dataFilters: [{ developerMetadataLookup: { metadataKey: MARK_KEY } }],
          developerMetadata: { metadataValue: mark },
          fields: 'metadataValue'
        }
      };
    const location = { spreadsheet: true };
    return {
      createDeveloperMetadata: {
        developerMetadata: { metadataKey: MARK_KEY, metadataValue: mark, location, visibility: 'PROJECT' }
      }
    };
  }
}
