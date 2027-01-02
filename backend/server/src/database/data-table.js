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

  constructor(sheet, meta) {
    this.#columns = columnsOf(meta);
    this.#table = new Table(
      sheet,
      this.#columns.map(({ header }) => header)
    );
  }

  get rows() {
    this.#rows ??= this.#table.rows
      .filter(row => row['代號'] !== '')
      .map(row => Object.fromEntries(this.#columns.map(({ name, header, kind }) => [name, fromCell(row[header], kind)])));
    return this.#rows;
  }

  insert(data) {
    const id = Math.max(0, ...this.rows.map(row => row.id)) + 1;
    this.#write(this.rows.length + HEADER_ROW + 1, { ...data, id });
    this.#rows.push(Object.fromEntries(this.#columns.map(({ name }) => [name, { ...data, id }[name] ?? null])));
    return id;
  }

  update(id, data) {
    const at = this.#indexOf(id);
    this.#write(at + HEADER_ROW + 1, data);
    Object.assign(this.#rows[at], data);
  }

  remove(id) {
    const at = this.#indexOf(id);
    this.#table.remove(at + HEADER_ROW + 1);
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
