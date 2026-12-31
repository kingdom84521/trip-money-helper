import { ApiError, ErrorKind } from '../../../common/api-error.js';
import { BACKUP_COLUMN, ID_COLUMN, MARK_KEY, markTab, removeMark, tabRange } from './sheet-cells.js';

const SPREADSHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const TAB_FIELDS =
  'sheets(properties(sheetId,title,gridProperties.rowCount),developerMetadata(metadataId,metadataKey,metadataValue))';

/**
 * 試算表裡的一個分頁。about 是網站寫在分頁上看不見的標記，沒有就不是網站的。
 * @typedef {{ sheet: number, title: string, height: number, about: object | null, mark?: number, rows?: any[][] }} Tab
 */

function readMark(metadata = []) {
  const mark = metadata.find(item => item.metadataKey === MARK_KEY);
  try {
    return { about: JSON.parse(mark.metadataValue), mark: mark.metadataId };
  } catch {
    return { about: null }; // 沒有標記，或是看不懂，就當作不是我們的
  }
}

export function parseBackup(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null; // 自己改壞的那一格，不影響其他筆
  }
}

const lookup = filter => ({ developerMetadataLookup: filter });

export class SpreadsheetRepository {
  #client;
  #layouts = new Map(); // 每一份試算表有哪些分頁。記著就不用每次都先問一次

  constructor(client) {
    this.#client = client;
  }

  forget(file) {
    if (file) this.#layouts.delete(file);
    else this.#layouts.clear();
  }

  /** @returns {Promise<Tab[]>} */
  async tabs(file) {
    const info = await this.#client.json(`${SPREADSHEETS}/${file}?fields=${encodeURIComponent(TAB_FIELDS)}`);
    return info.sheets.map(({ properties, developerMetadata }) => ({
      sheet: properties.sheetId,
      title: properties.title,
      height: properties.gridProperties.rowCount,
      ...readMark(developerMetadata)
    }));
  }

  /**
   * 一次讀完一份試算表裡所有網站的分頁，內容放在每一頁的 rows。
   * 所有使用者共用同一個讀取次數的上限，所以平常每一份只讀一次；分頁多了、少了，才重新問有哪些分頁。
   */
  async read(file) {
    const known = this.#layouts.get(file);
    const tabs = (known && (await this.#fill(file, known))) || (await this.#readFresh(file));
    this.#layouts.set(file, tabs);
    return tabs;
  }

  async rows(file, tab) {
    const range = encodeURIComponent(`${tabRange(tab.title)}A1:AZ`);
    return (await this.#client.json(`${SPREADSHEETS}/${file}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`)).values || [];
  }

  change(file, requests) {
    return this.#client.json(`${SPREADSHEETS}/${file}:batchUpdate`, { method: 'POST', body: { requests } });
  }

  write(file, data) {
    return this.#client.json(`${SPREADSHEETS}/${file}/values:batchUpdate`, {
      method: 'POST',
      body: { valueInputOption: 'USER_ENTERED', data }
    });
  }

  /** 換掉分頁上的標記。idFor 回傳新的代號，null 就是不要標記了。 */
  async renameTabs(file, tabs, idFor) {
    this.forget(file);
    const renamed = tabs.map(tab => {
      const id = idFor(String(tab.about.id).split(':')[1] || '');
      return { tab, about: id && { id, ...(tab.about.look && { look: tab.about.look }) } };
    });
    const requests = renamed.flatMap(({ tab, about }) => [removeMark(tab.mark), ...(about ? [markTab(tab.sheet, about)] : [])]);
    if (requests.length) await this.change(file, requests);
    renamed.forEach(({ tab, about }) => Object.assign(tab, { about }));
  }

  /** 一個分頁裡每一列的備份，也就是那一筆的完整內容。 */
  backupsIn({ rows }, isRemoved) {
    const names = (rows[0] || []).map(String);
    const backup = names.indexOf(BACKUP_COLUMN);
    const id = names.indexOf(ID_COLUMN);
    if (backup < 0) return [];
    return rows
      .slice(1)
      .filter(row => row[backup] && !isRemoved(row[id]))
      .map(row => parseBackup(row[backup]))
      .filter(Boolean);
  }

  async #readFresh(file) {
    const tabs = await this.tabs(file);
    if (!tabs.some(tab => tab.about)) return tabs;
    const filled = await this.#fill(file, tabs);
    if (filled) return filled;
    this.forget(file);
    throw new ApiError(ErrorKind.UNAVAILABLE, 'Google 試算表暫時沒有回應，等一下會再試。');
  }

  /** 把內容放進每一個分頁。跟試算表現在的分頁對不上就回傳 null。 */
  async #fill(file, tabs) {
    const ours = tabs.filter(tab => tab.about);
    const filters = [{ metadataKey: MARK_KEY }, ...ours.map(tab => ({ metadataId: tab.mark }))].map(lookup);
    const { valueRanges = [] } = await this.#client.json(`${SPREADSHEETS}/${file}/values:batchGetByDataFilter`, {
      method: 'POST',
      body: { valueRenderOption: 'UNFORMATTED_VALUE', dataFilters: filters }
    });
    const found = valueRanges.map(({ valueRange, dataFilters = [] }) => {
      const marks = dataFilters.map(filter => filter.developerMetadataLookup?.metadataId);
      const place = /^(.*)!A1:[A-Z]+(\d+)$/.exec(valueRange.range);
      return { tab: ours.find(tab => marks.includes(tab.mark)), place, rows: valueRange.values || [] };
    });
    const matches =
      found.length === ours.length &&
      found.every(item => item.tab && item.place) &&
      new Set(found.map(item => item.tab)).size === ours.length;
    if (!matches) return null;
    return tabs.map(tab => {
      const item = found.find(other => other.tab === tab);
      return item ? { ...tab, title: unquote(item.place[1]), height: Number(item.place[2]), rows: item.rows } : tab;
    });
  }
}

const unquote = title => title.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
