import { BACKUP_COLUMN, columnLetter, ID_COLUMN, updateMark } from './sheet-cells.js';

/** 試算表長什麼樣子：欄寬、數字格式和狀態的顏色。每個分頁只在建立時或版本換新時套用一次，之後自己改的不會被蓋掉。 */
export const LOOK_VERSION = 2;

export const FONT = 'Noto Sans TC';
export const INK = {
  navy: '#1d3f72',
  text: '#16233a',
  soft: '#5b6b84',
  line: '#dde5ef',
  pale: '#eef3fa',
  white: '#ffffff',
  faded: '#8a96a8'
};

const TAGS = {
  orange: ['#fbe3dc', '#7d2408'],
  blue: ['#dfe8f3', '#1d3f72'],
  green: ['#dcefe3', '#1d5a38'],
  gray: ['#eceef1', '#5b6472']
};
const STATES = {
  狀態: { 還沒買: 'orange', 買了: 'green', 備案: 'gray', 沒有賣: 'gray' },
  進度: { 待填: 'gray', 未達門檻: 'gray', 等海關確認: 'orange', 海關已確認: 'blue', 已收到: 'green' }
};
const DEFAULT_WIDTH = 110;
const WIDTH = {
  日期: 100,
  時間: 72,
  買了什麼: 260,
  買什麼: 280,
  地點: 240,
  去哪裡: 240,
  哪一站: 220,
  在哪裡買: 280,
  店名: 180,
  名稱: 220,
  備註: 280,
  雨天備案: 280,
  怎麼去下一站: 140,
  算在誰身上: 150,
  幣別: 72,
  數量: 72,
  匯率: 88,
  稅率: 80,
  圖片: 100,
  座標: 180
};
const AMOUNTS = [
  '金額',
  '單價',
  '小計',
  '實際花費',
  '匯率',
  '我付的',
  '我分擔的',
  '代購',
  '商品',
  '運費',
  '代購費',
  '要收多少',
  '收到多少',
  '還差多少',
  '預計退稅',
  '收到的退稅'
];
const COUNTS = ['數量', '待幾小時', '要幾分鐘'];
const NUMBERS = [...AMOUNTS, ...COUNTS];
const LONG = ['買了什麼', '買什麼', '名稱', '地點', '去哪裡', '哪一站', '在哪裡買', '備註', '雨天備案'];
const MAIN = ['買了什麼', '買什麼', '誰', '地點', '去哪裡', '還差多少', '我分擔的']; // 最想看的欄位用粗體
const DATES = ['日期', '哪一天買'];
const OFTEN_EMPTY = ['哪一站', '在哪裡買', '哪一天買', '圖片'];
const INACTIVE_STATES = ['備案', '沒有賣'];

const channel = (hex, start) => parseInt(hex.slice(start, start + 2), 16) / 255;
export const rgb = hex => ({ red: channel(hex, 1), green: channel(hex, 3), blue: channel(hex, 5) });
export const words = (fontSize, color, bold = false) => ({ fontFamily: FONT, fontSize, bold, foregroundColor: rgb(color) });

export const paint = (range, format) => ({
  repeatCell: {
    range,
    cell: { userEnteredFormat: format },
    fields: Object.keys(format)
      .map(key => `userEnteredFormat.${key}`)
      .join(',')
  }
});

export const resize = (sheetId, dimension, { from, to, size }) => ({
  updateDimensionProperties: {
    range: { sheetId, dimension, startIndex: from, endIndex: to },
    properties: { pixelSize: size },
    fields: 'pixelSize'
  }
});

export const when = (range, formula, format) => ({
  addConditionalFormatRule: {
    index: 0,
    rule: {
      ranges: [range],
      booleanRule: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] }, format }
    }
  }
});

const padding = (top, bottom) => ({ left: 10, right: 10, top, bottom });
const border = (style, color) => ({ style, colorStyle: { rgbColor: rgb(color) } });

function tableRequests(tab, width) {
  const sheetId = tab.sheet;
  const header = { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: width };
  const body = { sheetId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: width };
  return [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1, hideGridlines: true } },
        fields: 'gridProperties(frozenRowCount,hideGridlines)'
      }
    },
    paint(body, { textFormat: words(10, INK.text), verticalAlignment: 'MIDDLE', wrapStrategy: 'CLIP', padding: padding(7, 7) }),
    { updateBorders: { range: { ...body, endRowIndex: tab.height }, innerHorizontal: border('SOLID', INK.line) } },
    paint(header, {
      backgroundColor: rgb(INK.white),
      textFormat: words(10, INK.soft, true),
      verticalAlignment: 'MIDDLE',
      wrapStrategy: 'CLIP',
      padding: padding(4, 4)
    }),
    { updateBorders: { range: header, bottom: border('SOLID_MEDIUM', INK.navy) } },
    resize(sheetId, 'ROWS', { from: 0, to: 1, size: 40 })
  ];
}

function amountPattern(name, unit) {
  if (name === '匯率') return '0.0000';
  return unit || '#,##0';
}

function columnRequests(name, index, { sheetId, unit }) {
  const whole = { sheetId, startRowIndex: 0, startColumnIndex: index, endColumnIndex: index + 1 };
  const body = { ...whole, startRowIndex: 1 };
  const requests = [resize(sheetId, 'COLUMNS', { from: index, to: index + 1, size: WIDTH[name] || DEFAULT_WIDTH })];
  if (DATES.includes(name))
    requests.push(paint(body, { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' }, horizontalAlignment: 'LEFT' }));
  if (NUMBERS.includes(name)) requests.push(paint(whole, { horizontalAlignment: 'RIGHT' }));
  if (AMOUNTS.includes(name))
    requests.push(paint(body, { numberFormat: { type: 'NUMBER', pattern: amountPattern(name, unit) } }));
  if (LONG.includes(name)) requests.push(paint(body, { wrapStrategy: 'WRAP' }));
  if (MAIN.includes(name)) requests.push(paint(body, { textFormat: words(10, INK.text, true) }));
  if (STATES[name]) {
    requests.push(
      paint(body, { horizontalAlignment: 'CENTER', textFormat: words(10, INK.text, true) }),
      paint({ ...whole, endRowIndex: 1 }, { horizontalAlignment: 'CENTER' })
    );
  }
  return requests;
}

/** 還沒填、還沒買這些文字淡一點，數字才看得清楚。 */
function placeholderRequests(names, sheetId) {
  return names.flatMap((name, index) => {
    if (!NUMBERS.includes(name) && !OFTEN_EMPTY.includes(name)) return [];
    const cell = `${columnLetter(index)}2`;
    const range = { sheetId, startRowIndex: 1, startColumnIndex: index, endColumnIndex: index + 1 };
    return [
      when(range, `=OR(LEFT(${cell},1)="沒",LEFT(${cell},2)="還沒")`, {
        textFormat: { foregroundColor: rgb(INK.faded), bold: false }
      })
    ];
  });
}

function stateRequests(names, sheetId) {
  const index = names.findIndex(name => STATES[name]);
  if (index < 0) return [];
  const cell = `$${columnLetter(index)}2`;
  const isInactive = `=OR(${INACTIVE_STATES.map(state => `${cell}="${state}"`).join(',')})`;
  const wholeRow = { sheetId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: names.length };
  const column = { ...wholeRow, startColumnIndex: index, endColumnIndex: index + 1 };
  const colors = Object.entries(STATES[names[index]]).map(([state, tag]) => {
    const [background, text] = TAGS[tag];
    return when(column, `=${cell}="${state}"`, { backgroundColor: rgb(background), textFormat: { foregroundColor: rgb(text) } });
  });
  return [when(wholeRow, isInactive, { textFormat: { foregroundColor: rgb(INK.faded) } }), ...colors];
}

/** 一個分頁的外觀。unit 是金額要多寫的單位。 */
export function styleTab(tab, names, unit) {
  const sheetId = tab.sheet;
  const visible = names.map((name, index) => ({ name, index })).filter(({ name }) => ![ID_COLUMN, BACKUP_COLUMN].includes(name));
  return [
    ...tableRequests(tab, names.length),
    ...visible.flatMap(({ name, index }) => columnRequests(name, index, { sheetId, unit })),
    ...placeholderRequests(names, sheetId),
    ...stateRequests(names, sheetId),
    updateMark(sheetId, { ...tab.about, look: LOOK_VERSION })
  ];
}
