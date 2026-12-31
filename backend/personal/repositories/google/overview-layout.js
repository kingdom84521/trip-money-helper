import { TABLE_ROW } from '../../domain/overview-position.js';
import { FONT, INK, paint, resize, rgb, when, words } from './sheet-styles.js';

/** 總覽：最上面三個數字，中間兩張圖，下面是一列一天、一欄一個類別的表。表的長度會變，所以放最下面。 */
const COLUMNS = 26;
const LAST_ROW = 120;
const TITLE_WIDTH = 9;
const CARD_WIDTH = 3;
const CARD_ROWS = { title: 3, amount: 4, detail: 5 };
const CHART = { row: 6, width: 506, height: 336, gap: 12, categories: 10, days: 40 };

const area = (sheetId, { rows: [top, bottom], columns: [left, right] }) => ({
  sheetId,
  startRowIndex: top - 1,
  endRowIndex: bottom,
  startColumnIndex: left,
  endColumnIndex: right
});

const putCell = (sheetId, [row, column], text) => ({
  updateCells: {
    start: { sheetId, rowIndex: row - 1, columnIndex: column },
    fields: 'userEnteredValue',
    rows: [{ values: [{ userEnteredValue: text.startsWith('=') ? { formulaValue: text } : { stringValue: text } }] }]
  }
});

const merge = range => ({ mergeCells: { range, mergeType: 'MERGE_ALL' } });
const withUnit = currency => ({ type: 'NUMBER', pattern: `${currency.pattern}" ${currency.name}"` });

/** 一張卡片的三行字，沒有的那一行就空著。 */
export const cardCells = (sheetId, index, lines) =>
  lines.map((text, line) => text && putCell(sheetId, [CARD_ROWS.title + line, index * CARD_WIDTH], text)).filter(Boolean);

function cardRequests(sheetId, index, { lines, local, home, count }) {
  const columns = [index * CARD_WIDTH, (index + 1) * CARD_WIDTH];
  const line = row => area(sheetId, { rows: [row, row], columns });
  const whole = area(sheetId, { rows: [CARD_ROWS.title, CARD_ROWS.detail], columns });
  const [background, text] = index ? [INK.pale, INK.navy] : [INK.navy, INK.white];
  const gap = { style: 'SOLID_THICK', colorStyle: { rgbColor: rgb(INK.white) } };
  const isLast = index === count - 1;
  return [
    ...Object.values(CARD_ROWS).map(row => merge(line(row))),
    paint(whole, {
      backgroundColor: rgb(background),
      padding: { left: 18, right: 12, top: 2, bottom: 4 },
      horizontalAlignment: 'LEFT',
      verticalAlignment: 'MIDDLE'
    }),
    paint(line(CARD_ROWS.title), { textFormat: words(11, text, true) }),
    paint(line(CARD_ROWS.amount), { textFormat: words(26, text, true), numberFormat: withUnit(local) }),
    paint(line(CARD_ROWS.detail), { textFormat: words(11, text), ...(!isLast && home && { numberFormat: withUnit(home) }) }),
    { updateBorders: { range: whole, ...(index && { left: gap }), ...(!isLast && { right: gap }) } },
    ...cardCells(sheetId, index, lines)
  ];
}

function chart({ sheetId, type, title, position, domain, series }) {
  const source = range => ({ sourceRange: { sources: [range] } });
  const axis = side => ({ position: side, format: { fontFamily: FONT, fontSize: 10, foregroundColor: rgb(INK.soft) } });
  return {
    position: {
      overlayPosition: {
        anchorCell: { sheetId, rowIndex: CHART.row, columnIndex: 0 },
        offsetXPixels: position * (CHART.width + CHART.gap),
        widthPixels: CHART.width,
        heightPixels: CHART.height
      }
    },
    spec: {
      title,
      titleTextFormat: words(12, INK.text, true),
      fontName: FONT,
      backgroundColorStyle: { rgbColor: rgb(INK.white) },
      basicChart: {
        chartType: type,
        legendPosition: 'NO_LEGEND',
        headerCount: 0,
        axis: [axis('BOTTOM_AXIS'), axis('LEFT_AXIS')],
        domains: [{ domain: source(domain) }],
        series: [
          {
            series: source(series),
            targetAxis: type === 'BAR' ? 'BOTTOM_AXIS' : 'LEFT_AXIS',
            colorStyle: { rgbColor: rgb(INK.navy) },
            dataLabel: { type: 'DATA', placement: 'OUTSIDE_END', textFormat: words(10, INK.text) }
          }
        ]
      }
    }
  };
}

function tableRequests(sheetId, { local }) {
  const table = { sheetId, startRowIndex: TABLE_ROW - 1, startColumnIndex: 0, endColumnIndex: COLUMNS };
  const days = { ...table, startRowIndex: TABLE_ROW + 1, startColumnIndex: 2 };
  const row = number => area(sheetId, { rows: [number, number], columns: [0, COLUMNS] });
  const heat = {
    minpoint: { colorStyle: { rgbColor: rgb(INK.white) }, type: 'NUMBER', value: '0' },
    maxpoint: { colorStyle: { rgbColor: rgb('#a9c1e2') }, type: 'MAX' }
  };
  return [
    paint(
      { ...table, startColumnIndex: 1 },
      { numberFormat: { type: 'NUMBER', pattern: local.pattern }, horizontalAlignment: 'RIGHT' }
    ),
    paint(days, { numberFormat: { type: 'NUMBER', pattern: `${local.pattern};-${local.pattern};"–"` } }),
    paint(row(TABLE_ROW), { textFormat: words(10, INK.soft, true) }),
    paint(row(TABLE_ROW + 1), { textFormat: words(10, INK.navy, true) }),
    paint(
      { ...table, startRowIndex: TABLE_ROW, startColumnIndex: 1, endColumnIndex: 2 },
      { textFormat: words(10, INK.navy, true) }
    ),
    { addConditionalFormatRule: { index: 0, rule: { ranges: [days], gradientRule: heat } } }, // 花越多的格子顏色越深
    when(row(TABLE_ROW + 1), `=A$${TABLE_ROW}<>""`, { backgroundColor: rgb(INK.pale) })
  ];
}

function sizeRequests(sheetId) {
  const rows = [
    { from: 0, to: 1, size: 56 },
    { from: 1, to: 2, size: 6 },
    { from: 2, to: 3, size: 34 },
    { from: 3, to: 4, size: 50 },
    { from: 4, to: 5, size: 34 },
    { from: TABLE_ROW - 1, to: LAST_ROW, size: 28 }
  ];
  const columns = [
    { from: 0, to: 1, size: 130 },
    { from: 1, to: 2, size: 120 },
    { from: 2, to: COLUMNS, size: 110 }
  ];
  return [...rows.map(row => resize(sheetId, 'ROWS', row)), ...columns.map(column => resize(sheetId, 'COLUMNS', column))];
}

/** content 是 { title, table, cards, local, home }；local 和 home 是 { name, pattern }。 */
export function overviewRequests(sheetId, content) {
  const title = area(sheetId, { rows: [1, 1], columns: [0, TITLE_WIDTH] });
  const count = content.cards.length;
  return [
    paint({ sheetId }, { textFormat: words(10, INK.text), verticalAlignment: 'MIDDLE' }),
    merge(title),
    paint(title, { textFormat: words(18, INK.navy, true) }),
    putCell(sheetId, [1, 0], content.title),
    ...content.cards.flatMap((lines, index) =>
      cardRequests(sheetId, index, { lines, local: content.local, home: content.home, count })
    ),
    putCell(sheetId, [TABLE_ROW, 0], content.table),
    ...tableRequests(sheetId, content),
    ...sizeRequests(sheetId)
  ];
}

export function overviewCharts(sheetId, { local }) {
  const range = (rows, columns) => area(sheetId, { rows, columns });
  const categories = [2, 2 + CHART.categories];
  const days = [TABLE_ROW + 2, TABLE_ROW + 2 + CHART.days];
  return [
    chart({
      sheetId,
      type: 'BAR',
      title: `花在哪裡（${local.name}）`,
      position: 0,
      domain: range([TABLE_ROW, TABLE_ROW], categories),
      series: range([TABLE_ROW + 1, TABLE_ROW + 1], categories)
    }),
    chart({
      sheetId,
      type: 'COLUMN',
      title: `每天花多少（${local.name}）`,
      position: 1,
      domain: range(days, [0, 1]),
      series: range(days, [1, 2])
    })
  ];
}

export const overviewSize = { rowCount: LAST_ROW, columnCount: COLUMNS, hideGridlines: true };
