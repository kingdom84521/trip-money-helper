import { MikroORM } from '@mikro-orm/core';
import compiledFunctions from './compiled-functions.js';
import { DataTable } from './data-table.js';
import { OPTIONS } from './orm-options.js';

/** 每個 Model 的資料在哪裡：看得到的分頁由 sources 整理，其他的是看不到的資料表。 */
class Tables {
  #workbook;
  #sources;
  #known = new Map();

  constructor(workbook, sources) {
    this.#workbook = workbook;
    this.#sources = sources;
  }

  of(meta) {
    const { tableName } = meta;
    if (!this.#known.has(tableName)) this.#known.set(tableName, this.#open(meta));
    return this.#known.get(tableName);
  }

  #open(meta) {
    const source = this.#sources[meta.tableName];
    if (source) return { rows: source(this.#workbook).map((row, i) => ({ id: i + 1, ...row })) };
    return new DataTable(this.#workbook.sheet(meta.tableName), meta);
  }
}

/** 打開一份試算表當作資料庫。sources 是 { 表: workbook => 每一筆 }，見 database/sources。 */
export function openDatabase({ workbook, sources = {}, subscribers = [] }) {
  return new MikroORM({ ...OPTIONS, driverOptions: { tables: new Tables(workbook, sources) }, subscribers, compiledFunctions });
}
