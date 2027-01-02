import { columnsOf } from './data-table.js';
import { RECORDS } from '../models/records.js';

const ROWS = 200;

const tableRequests = ({ name, headers }, sheetId) => [
  {
    addSheet: {
      properties: { sheetId, title: name, hidden: true, gridProperties: { rowCount: ROWS, columnCount: headers.length } }
    }
  },
  {
    updateCells: {
      start: { sheetId, rowIndex: 0, columnIndex: 0 },
      rows: [{ values: headers.map(stringValue => ({ userEnteredValue: { stringValue } })) }],
      fields: 'userEnteredValue'
    }
  }
];

/** 建立看不到的資料表，每個 Model 一張。others 是不屬於 Model 的 [{ name, headers }]。已經有的不動。 */
export function createTableRequests({ tabs, firstId, others = [] }) {
  const models = RECORDS.map(schema => {
    const { meta } = schema.init();
    return { name: meta.tableName, headers: columnsOf(meta).map(({ header }) => header) };
  });
  return [...models, ...others]
    .filter(({ name }) => !tabs.includes(name))
    .flatMap((table, i) => tableRequests(table, firstId + i));
}
