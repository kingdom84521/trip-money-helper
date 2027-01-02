import { Day, readDay } from '../sheets/day.js';
import { Table } from '../sheets/table.js';

const HEADER_ROW = 1;

/** 一個 Model 在試算表裡的欄位：[{ name: 程式裡的名稱, header: 第一列寫的, kind }]。 */
export const columnsOf = meta =>
  meta.props
    .filter(({ fieldNames, persist }) => fieldNames && persist !== false)
    .map(({ name, fieldNames, columnTypes, runtimeType }) => ({
      name,
      header: fieldNames[0],
      kind: columnTypes?.[0] === 'date' ? 'date' : runtimeType
    }));

const isEmpty = value => value === null || value === undefined || value === '';

function toCell(value, kind) {
  if (isEmpty(value)) return '';
  return kind === 'date' ? new Day(value) : value;
}

function fromCell(value, kind) {
  if (kind === 'date') return readDay(value);
  if (kind === 'string') return String(value);
  if (kind === 'boolean') return value === true;
  return value === '' ? null : value;
}

/** 一張看不到的資料表：第一列是欄位名稱，之後一筆一列。 */
export class DataTable {
  #table;
  #columns;
  #rows = null;
  #places = []; // 每一筆在第幾列。中間可能有空的列

  constructor(sheet, meta) {
    this.#columns = columnsOf(meta);
    this.#table = new Table(
      sheet,
      this.#columns.map(({ header }) => header)
    );
  }

  get rows() {
    if (!this.#rows) this.#read();
    return this.#rows;
  }

  /** 代號不是整數的不算，重複的只認第一筆。 */
  #read() {
    const records = new Map();
    this.#table.rows
      .filter(row => Number.isInteger(row['代號']))
      .forEach(row => {
        if (!records.has(row['代號'])) records.set(row['代號'], row);
      });
    this.#places = [...records.values()].map(({ row }) => row);
    this.#rows = [...records.values()].map(row =>
      Object.fromEntries(this.#columns.map(({ name, header, kind }) => [name, fromCell(row[header], kind)]))
    );
  }

  insert(data) {
    const id = Math.max(0, ...this.rows.map(row => row.id)) + 1;
    const place = Math.max(HEADER_ROW, this.#table.lastRow) + 1;
    this.#write(place, { ...data, id });
    this.#places.push(place);
    this.#rows.push(Object.fromEntries(this.#columns.map(({ name }) => [name, { ...data, id }[name] ?? null])));
    return id;
  }

  update(id, data) {
    const at = this.#indexOf(id);
    this.#write(this.#places[at], data);
    Object.assign(this.#rows[at], data);
  }

  remove(id) {
    const at = this.#indexOf(id);
    const [place] = this.#places.splice(at, 1);
    this.#table.remove(place);
    this.#places = this.#places.map(each => (each > place ? each - 1 : each));
    this.#rows.splice(at, 1);
  }

  #indexOf(id) {
    return this.rows.findIndex(row => row.id === id);
  }

  #write(row, data) {
    const changed = this.#columns.filter(({ name }) => name in data);
    this.#table.set(row, Object.fromEntries(changed.map(({ name, header, kind }) => [header, toCell(data[name], kind)])));
  }
}
