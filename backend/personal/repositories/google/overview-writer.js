import { columnLetter, markTab, randomSheetId, tabRange, uniqueTitle, updateMark } from './sheet-cells.js';
import { cardCells, overviewCharts, overviewRequests, overviewSize } from './overview-layout.js';
import { LOOK_VERSION } from './sheet-styles.js';

const TITLE = '總覽';
const REFUND_CARD = 2;
/** 總覽的公式會用到的分頁：花費、代購對帳、退稅。 */
const SOURCES = ['', 'owe', 'tax'];

const partOf = tab => String(tab.about?.id).split(':')[1] || '';

/** 總覽全部是公式，會跟著其他分頁變。只建一次，自己改掉或刪掉都不會再動；網站的版面換新版時會重新建一次。 */
export class OverviewWriter {
  #sheets;

  constructor(sheets) {
    this.#sheets = sheets;
  }

  /**
   * @param {{ file: string, tabs: object[], id: string, wasMade: boolean, describe: (source: object) => object }} job
   * @returns {Promise<number | null>} 總覽是哪一個分頁；沒有變就是 null
   */
  async sync({ file, tabs, id, wasMade, describe }) {
    const aboutId = `${id}:overview`;
    const existing = tabs.find(tab => tab.about?.id === aboutId);
    const hasTax = tabs.some(tab => tab.about?.id === `${id}:tax`);
    const isCurrent = existing?.about.look === LOOK_VERSION;
    if (existing ? isCurrent && Boolean(existing.about.tax) === hasTax : wasMade) return existing?.sheet ?? null;

    this.#sheets.forget(file);
    const about = { id: aboutId, look: LOOK_VERSION, ...(hasTax && { tax: true }) };
    const content = describe(await this.#sourcesOf(file, tabs, id));
    if (isCurrent) return this.#updateRefundCard(file, existing, { about, content });
    return this.#create(file, tabs, { existing, about, content });
  }

  async #sourcesOf(file, tabs, id) {
    const own = tabs.filter(tab => tab.about && String(tab.about.id).split(':')[0] === id && SOURCES.includes(partOf(tab)));
    const describe = async tab => [partOf(tab), { tab, names: ((await this.#sheets.rows(file, tab))[0] || []).map(String) }];
    const headers = new Map(await Promise.all(own.map(describe)));
    return {
      has: part => headers.has(part),
      range: part => tabRange(headers.get(part).tab.title),
      column: (part, name) => columnLetter(headers.get(part).names.indexOf(name))
    };
  }

  /** 剛有退稅的分頁，只換那一個數字的公式。 */
  async #updateRefundCard(file, tab, { about, content }) {
    await this.#sheets.change(file, [
      ...cardCells(tab.sheet, REFUND_CARD, content.cards[REFUND_CARD]),
      updateMark(tab.sheet, about)
    ]);
    return tab.sheet;
  }

  async #create(file, tabs, { existing, about, content }) {
    const sheetId = randomSheetId();
    const title = existing?.title || uniqueTitle(tabs, TITLE);
    const charts = overviewCharts(sheetId, content).map(chart => ({ ...chart, chartId: randomSheetId() }));
    await this.#sheets.change(file, [
      ...(existing ? [{ deleteSheet: { sheetId: existing.sheet } }] : []),
      { addSheet: { properties: { sheetId, title, index: 0, gridProperties: overviewSize } } },
      markTab(sheetId, about),
      ...overviewRequests(sheetId, content),
      ...charts.map(chart => ({ addChart: { chart } }))
    ]);
    // 建立的時候圖表的顏色和標籤會不見，要再給一次
    await this.#sheets.change(
      file,
      charts.map(({ chartId, spec }) => ({ updateChartSpec: { chartId, spec } }))
    );
    return sheetId;
  }
}
