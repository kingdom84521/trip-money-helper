import { HEADERS, TAB } from '../database/sources/new-trip-layout.js';

/** 照範本（frontend/public/templates/new-trip.json）建立分頁。已經有的分頁不會動。 */
const ROWS = 1000;

const colorOf = hex => {
  const [red, green, blue] = [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  return { red, green, blue };
};

const letterOf = index => String.fromCharCode(65 + index);

const valueOf = content => {
  if (Object(content) !== content) return valueOf({ value: content });
  if (content.formula) return { formulaValue: content.formula };
  return typeof content.value === 'number' ? { numberValue: content.value } : { stringValue: content.value };
};

const listRule = values => ({
  condition: { type: 'ONE_OF_LIST', values: values.map(userEnteredValue => ({ userEnteredValue })) },
  strict: true,
  showCustomUi: true
});

const rangeRule = source => ({
  condition: { type: 'ONE_OF_RANGE', values: [{ userEnteredValue: `=${source}` }] },
  strict: false,
  showCustomUi: true
});

const CHECKBOX = { condition: { type: 'BOOLEAN' }, strict: true };

function ruleOf({ check, choices }, { lists, sheets }) {
  if (check) return CHECKBOX;
  if (typeof choices === 'string') return listRule(lists[choices]);
  if (!choices) return null;
  const at = sheets.find(({ name }) => name === choices.sheet).columns.findIndex(({ name }) => name === choices.column);
  return rangeRule(`'${choices.sheet}'!$${letterOf(at)}$2:$${letterOf(at)}$${ROWS}`);
}

function headerCell({ name, note }, { header, headerText }) {
  const format = { backgroundColor: colorOf(header), textFormat: { bold: true, foregroundColor: colorOf(headerText) } };
  return { userEnteredValue: { stringValue: name }, userEnteredFormat: format, ...(note && { note }) };
}

function columnRequests(column, { sheetId, at, template }) {
  const range = (from, to) => ({
    sheetId,
    startRowIndex: from,
    endRowIndex: to,
    startColumnIndex: at,
    endColumnIndex: at + 1
  });
  const rule = ruleOf(column, template);
  const backgroundColor = column.input && colorOf(template.style.input);
  const rows = column.rows?.map(content => ({
    values: [
      {
        userEnteredValue: valueOf(content),
        ...(content?.choices && { dataValidation: listRule(template.lists[content.choices]) })
      }
    ]
  }));
  return [
    column.width && {
      updateDimensionProperties: {
        range: { sheetId, dimension: 'COLUMNS', startIndex: at, endIndex: at + 1 },
        properties: { pixelSize: column.width },
        fields: 'pixelSize'
      }
    },
    column.input && {
      repeatCell: {
        range: range(1, 1 + column.input),
        cell: { userEnteredFormat: { backgroundColor } },
        fields: 'userEnteredFormat.backgroundColor'
      }
    },
    rule && { setDataValidation: { range: range(1, ROWS), rule } },
    rows && {
      updateCells: {
        start: { sheetId, rowIndex: 1, columnIndex: at },
        rows,
        fields: 'userEnteredValue,dataValidation'
      }
    }
  ].filter(Boolean);
}

function sheetRequests(sheet, { sheetId, template }) {
  const { name, columns, hidden = false } = sheet;
  const gridProperties = { rowCount: ROWS, columnCount: columns.length, frozenRowCount: 1 };
  return [
    { addSheet: { properties: { sheetId, title: name, hidden, gridProperties } } },
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: [{ values: columns.map(column => headerCell(column, template.style)) }],
        fields: 'userEnteredValue,userEnteredFormat,note'
      }
    },
    ...columns.flatMap((column, at) => columnRequests(column, { sheetId, at, template }))
  ];
}

/**
 * tabs 是已經有的分頁，skip 是不用建立的。currencies 是這一團用的兩種錢，例如 ['日圓（JPY）', '台幣（TWD）']。
 * 選單會指到別的分頁，所以先把分頁都建好，再設定每一欄。
 */
export function templateRequests(template, { tabs, skip = [], currencies, firstId }) {
  const missing = template.sheets.filter(({ name }) => !tabs.includes(name) && !skip.includes(name));
  const requests = missing.flatMap((sheet, i) =>
    sheetRequests(withCurrencies(sheet, currencies), { sheetId: firstId + i, template })
  );
  const isAdding = request => Boolean(request.addSheet);
  return [...requests.filter(isAdding), ...requests.filter(request => !isAdding(request))];
}

function withCurrencies(sheet, currencies) {
  const [, , , name, content] = HEADERS[TAB.SETTING];
  if (!currencies || !sheet.columns.some(column => column.name === name)) return sheet;
  const columns = sheet.columns.map(column =>
    column.name === content
      ? { ...column, rows: column.rows.map((row, i) => (currencies[i] ? { ...row, value: currencies[i] } : row)) }
      : column
  );
  return { ...sheet, columns };
}
