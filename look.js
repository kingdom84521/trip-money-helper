// 試算表長什麼樣子：總覽的版面和圖表，以及每個分頁的欄寬、數字格式和狀態的顏色。只決定怎麼顯示，不碰內容（內容見 sheets.js）。
// 每個分頁只在建立時套用一次，套用過哪一版記在看不見的標記裡（look）。之後自己改的不會被蓋掉，網站換版才會重新套用。
const LOOK = 1,
  FONT = 'Noto Sans TC',
  TABLE = 24; // TABLE 是總覽的表從第幾列開始
const INK = { navy: '#1d3f72', text: '#16233a', soft: '#5b6b84', line: '#dde5ef', pale: '#eef3fa', white: '#ffffff' };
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
  圖片: 100
};
const NUMBERS = [
  '金額',
  '單價',
  '數量',
  '小計',
  '實際花費',
  '匯率',
  '我付的',
  '我分擔的',
  '商品',
  '運費',
  '代購費',
  '要收多少',
  '收到多少',
  '還差多少',
  '預計退稅',
  '收到的退稅',
  '待幾小時',
  '要幾分鐘'
];
const LONG = ['買了什麼', '買什麼', '名稱', '地點', '去哪裡', '哪一站', '在哪裡買', '備註', '雨天備案'];
const MAIN = ['買了什麼', '買什麼', '誰', '地點', '去哪裡', '還差多少', '我分擔的']; // 最想看的欄位用粗體

const rgb = hex => ({
  red: parseInt(hex.slice(1, 3), 16) / 255,
  green: parseInt(hex.slice(3, 5), 16) / 255,
  blue: parseInt(hex.slice(5, 7), 16) / 255
});
const words = (size, color, bold) => ({ fontFamily: FONT, fontSize: size, bold: Boolean(bold), foregroundColor: rgb(color) });
const paint = (range, format) => ({
  repeatCell: {
    range,
    cell: { userEnteredFormat: format },
    fields: Object.keys(format)
      .map(f => 'userEnteredFormat.' + f)
      .join(',')
  }
});
const resize = (sheetId, dimension, from, to, pixelSize) => ({
  updateDimensionProperties: {
    range: { sheetId, dimension, startIndex: from, endIndex: to },
    properties: { pixelSize },
    fields: 'pixelSize'
  }
});
const when = (range, formula, format) => ({
  addConditionalFormatRule: {
    index: 0,
    rule: {
      ranges: [range],
      booleanRule: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] }, format }
    }
  }
});
const decimals = c => (digits(c) ? '#,##0.' + '0'.repeat(digits(c)) : '#,##0');

async function dressTab(tab, names, page) {
  const sheetId = tab.sheet,
    last = names.length,
    below = (i, to) => ({ sheetId, startRowIndex: 1, startColumnIndex: i, endColumnIndex: to || i + 1 }),
    at = names.findIndex(n => STATES[n]);
  const work = [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1, hideGridlines: true } },
        fields: 'gridProperties(frozenRowCount,hideGridlines)'
      }
    },
    paint(below(0, last), {
      textFormat: words(10, INK.text),
      verticalAlignment: 'MIDDLE',
      wrapStrategy: 'CLIP',
      padding: { left: 10, right: 10, top: 7, bottom: 7 }
    }),
    {
      updateBorders: {
        range: { sheetId, startRowIndex: 1, endRowIndex: tab.height, startColumnIndex: 0, endColumnIndex: last },
        innerHorizontal: { style: 'SOLID', colorStyle: { rgbColor: rgb(INK.line) } }
      }
    },
    paint(
      { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: last },
      {
        backgroundColor: rgb(INK.white),
        textFormat: words(10, INK.soft, true),
        verticalAlignment: 'MIDDLE',
        wrapStrategy: 'CLIP',
        padding: { left: 10, right: 10, top: 4, bottom: 4 }
      }
    ),
    {
      updateBorders: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: last },
        bottom: { style: 'SOLID_MEDIUM', colorStyle: { rgbColor: rgb(INK.navy) } }
      }
    },
    resize(sheetId, 'ROWS', 0, 1, 40)
  ];
  names.forEach((n, i) => {
    if ([GOOGLE.ID, GOOGLE.BACKUP].includes(n)) return;
    work.push(resize(sheetId, 'COLUMNS', i, i + 1, WIDTH[n] || 110));
    if (n === '日期' || n === '哪一天買')
      work.push(paint(below(i), { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' }, horizontalAlignment: 'LEFT' }));
    if (NUMBERS.includes(n)) {
      work.push(paint({ ...below(i), startRowIndex: 0 }, { horizontalAlignment: 'RIGHT' }));
      if (!['數量', '待幾小時', '要幾分鐘'].includes(n))
        work.push(
          paint(below(i), {
            numberFormat: { type: 'NUMBER', pattern: n === '匯率' ? '0.0000' : page.unit && n !== '匯率' ? page.unit : '#,##0' }
          })
        );
    }
    if (LONG.includes(n)) work.push(paint(below(i), { wrapStrategy: 'WRAP' }));
    if (MAIN.includes(n)) work.push(paint(below(i), { textFormat: words(10, INK.text, true) }));
    if (STATES[n])
      work.push(
        paint(below(i), { horizontalAlignment: 'CENTER', textFormat: words(10, INK.text, true) }),
        paint({ ...below(i), startRowIndex: 0, endRowIndex: 1 }, { horizontalAlignment: 'CENTER' })
      );
  });
  // 還沒填、還沒買這些文字淡一點，數字才看得清楚
  names.forEach((n, i) => {
    if (NUMBERS.includes(n) || ['哪一站', '在哪裡買', '哪一天買', '圖片'].includes(n))
      work.push(
        when(below(i), '=OR(LEFT(' + letter(i) + '2,1)="沒",LEFT(' + letter(i) + '2,2)="還沒")', {
          textFormat: { foregroundColor: rgb('#8a96a8'), bold: false }
        })
      );
  });
  if (at >= 0) {
    const cell = '$' + letter(at) + '2';
    work.push(
      when(below(0, last), '=OR(' + cell + '="備案",' + cell + '="沒有賣")', { textFormat: { foregroundColor: rgb('#8a96a8') } })
    ); // 現在輪不到的整列淡一點
    Object.entries(STATES[names[at]]).forEach(([value, tag]) =>
      work.push(
        when(below(at), '=' + cell + '="' + value + '"', {
          backgroundColor: rgb(TAGS[tag][0]),
          textFormat: { foregroundColor: rgb(TAGS[tag][1]) }
        })
      )
    );
  }
  work.push(lookMark(sheetId, (tab.about = { ...tab.about, look: LOOK })));
  await change(work);
}
const lookMark = (sheetId, about) => ({
  updateDeveloperMetadata: {
    dataFilters: [{ developerMetadataLookup: { metadataKey: GOOGLE.MARK, metadataLocation: { sheetId } } }],
    developerMetadata: { metadataValue: JSON.stringify(about) },
    fields: 'metadataValue'
  }
});

// ----- 總覽：最上面三個數字，中間兩張圖，下面是一列一天、一欄一個類別的表。表的長度會變，所以放最下面 -----
const box = (sheetId, r1, r2, c1, c2) => ({
  sheetId,
  startRowIndex: r1 - 1,
  endRowIndex: r2,
  startColumnIndex: c1,
  endColumnIndex: c2
});
const putCell = (sheetId, r, c, v) => ({
  updateCells: {
    start: { sheetId, rowIndex: r - 1, columnIndex: c },
    fields: 'userEnteredValue',
    rows: [{ values: [{ userEnteredValue: v[0] === '=' ? { formulaValue: v } : { stringValue: v } }] }]
  }
});
const cardCells = (sheetId, i, card) => card.map((v, r) => v && putCell(sheetId, 3 + r, i * 3, v)).filter(Boolean);
function overviewLook(sheetId, o) {
  const area = (...a) => box(sheetId, ...a),
    unitOf = m => ({ type: 'NUMBER', pattern: decimals(m) + '" ' + m + '"' }),
    white = { style: 'SOLID_THICK', colorStyle: { rgbColor: rgb(INK.white) } };
  const cards = o.cards.flatMap((card, i) => {
    const c = i * 3,
      [back, front] = i ? [INK.pale, INK.navy] : [INK.navy, INK.white];
    return [3, 4, 5]
      .map(r => ({ mergeCells: { range: area(r, r, c, c + 3), mergeType: 'MERGE_ALL' } }))
      .concat(
        paint(area(3, 5, c, c + 3), {
          backgroundColor: rgb(back),
          padding: { left: 18, right: 12, top: 2, bottom: 4 },
          horizontalAlignment: 'LEFT',
          verticalAlignment: 'MIDDLE'
        }),
        paint(area(3, 3, c, c + 3), { textFormat: words(11, front, true) }),
        paint(area(4, 4, c, c + 3), { textFormat: words(26, front, true), numberFormat: unitOf(o.out) }),
        paint(area(5, 5, c, c + 3), { textFormat: words(11, front), ...(i < 2 && o.home && { numberFormat: unitOf(o.home) }) }),
        { updateBorders: { range: area(3, 5, c, c + 3), ...(i && { left: white }), ...(i < 2 && { right: white }) } },
        cardCells(sheetId, i, card)
      );
  });
  const source = (r1, r2, c1, c2) => ({ sourceRange: { sources: [area(r1, r2, c1, c2)] } }),
    axis = position => ({ position, format: { fontFamily: FONT, fontSize: 10, foregroundColor: rgb(INK.soft) } });
  const chart = (chartType, title, left, domain, value) => ({
    addChart: {
      chart: {
        position: {
          overlayPosition: {
            anchorCell: { sheetId, rowIndex: 6, columnIndex: 0 },
            offsetXPixels: left,
            widthPixels: 506,
            heightPixels: 336
          }
        },
        spec: {
          title,
          titleTextFormat: words(12, INK.text, true),
          fontName: FONT,
          backgroundColorStyle: { rgbColor: rgb(INK.white) },
          basicChart: {
            chartType,
            legendPosition: 'NO_LEGEND',
            headerCount: 0,
            axis: [axis('BOTTOM_AXIS'), axis('LEFT_AXIS')],
            domains: [{ domain }],
            series: [
              {
                series: value,
                targetAxis: chartType === 'BAR' ? 'BOTTOM_AXIS' : 'LEFT_AXIS',
                colorStyle: { rgbColor: rgb(INK.navy) },
                dataLabel: { type: 'DATA', placement: 'OUTSIDE_END', textFormat: words(10, INK.text) }
              }
            ]
          }
        }
      }
    }
  });
  const T = TABLE,
    rows = { sheetId, startRowIndex: T - 1, startColumnIndex: 0, endColumnIndex: 26 },
    days = { ...rows, startRowIndex: T + 1, startColumnIndex: 2 };
  return [
    paint({ sheetId }, { textFormat: words(10, INK.text), verticalAlignment: 'MIDDLE' }),
    { mergeCells: { range: area(1, 1, 0, 9), mergeType: 'MERGE_ALL' } },
    paint(area(1, 1, 0, 9), { textFormat: words(18, INK.navy, true) }),
    putCell(sheetId, 1, 0, o.title),
    ...cards,
    putCell(sheetId, T, 0, o.table),
    paint(
      { ...rows, startColumnIndex: 1 },
      { numberFormat: { type: 'NUMBER', pattern: decimals(o.out) }, horizontalAlignment: 'RIGHT' }
    ),
    paint(days, { numberFormat: { type: 'NUMBER', pattern: decimals(o.out) + ';-' + decimals(o.out) + ';"–"' } }),
    paint(area(T, T, 0, 26), { textFormat: words(10, INK.soft, true) }),
    paint(area(T + 1, T + 1, 0, 26), { textFormat: words(10, INK.navy, true) }),
    paint({ ...rows, startRowIndex: T, startColumnIndex: 1, endColumnIndex: 2 }, { textFormat: words(10, INK.navy, true) }),
    {
      addConditionalFormatRule: {
        index: 0,
        rule: {
          ranges: [days],
          gradientRule: {
            minpoint: { colorStyle: { rgbColor: rgb(INK.white) }, type: 'NUMBER', value: '0' },
            maxpoint: { colorStyle: { rgbColor: rgb('#a9c1e2') }, type: 'MAX' }
          }
        }
      }
    }, // 花越多的格子顏色越深
    when(area(T + 1, T + 1, 0, 26), '=A$' + T + '<>""', { backgroundColor: rgb(INK.pale) }),
    resize(sheetId, 'ROWS', 0, 1, 56),
    resize(sheetId, 'ROWS', 1, 2, 6),
    resize(sheetId, 'ROWS', 2, 3, 34),
    resize(sheetId, 'ROWS', 3, 4, 50),
    resize(sheetId, 'ROWS', 4, 5, 34),
    resize(sheetId, 'ROWS', T - 1, 120, 28),
    resize(sheetId, 'COLUMNS', 0, 1, 130),
    resize(sheetId, 'COLUMNS', 1, 2, 120),
    resize(sheetId, 'COLUMNS', 2, 26, 110),
    chart('BAR', '花在哪裡（' + o.out + '）', 0, source(T, T, 2, 12), source(T + 1, T + 1, 2, 12)),
    chart('COLUMN', '每天花多少（' + o.out + '）', 518, source(T + 2, T + 42, 0, 1), source(T + 2, T + 42, 1, 2))
  ];
}
