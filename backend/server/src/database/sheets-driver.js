import { Connection, DatabaseDriver, EntityManager, Platform } from '@mikro-orm/core';

/** 告訴 MikroORM 試算表做得到什麼。一次一列，JSON 不用轉成文字。 */
class SheetsPlatform extends Platform {
  supportsTransactions() {
    return false; // 先改記憶體裡的試算表，最後由 Group 一次送給 Google，本來就是全部成功或全部沒寫
  }

  usesBatchInserts() {
    return false;
  }

  usesBatchUpdates() {
    return false;
  }

  convertsJsonAutomatically() {
    return true;
  }
}

class SheetsConnection extends Connection {
  async connect() {
    this.connected = true;
  }

  async isConnected() {
    return true;
  }

  async checkConnection() {
    return { ok: true };
  }

  async execute() {
    throw new Error('試算表沒有 SQL');
  }
}

const valuesOf = condition => condition?.$in ?? [condition];
const keyOf = value => (Array.isArray(value) ? value[0] : value);

/** 只支援「欄位等於」和「欄位是其中一個」，後端用得到的就是這兩種。 */
function matches(row, where) {
  if (Object(where) !== where) return row.id === where;
  return Object.entries(where).every(([name, condition]) => valuesOf(condition).some(value => row[name] === keyOf(value)));
}

/** MikroORM 用這個讀寫試算表。每個 Model 對到一個 table：{ rows, insert(data), update(id, data), remove(id) }。 */
export class SheetsDriver extends DatabaseDriver {
  platform = new SheetsPlatform();

  constructor(config) {
    super(config, []);
    this.connection = new SheetsConnection(config);
  }

  createEntityManager(useContext) {
    return new EntityManager(this.config, this, this.metadata, useContext);
  }

  #meta(entity) {
    return this.metadata.find(entity);
  }

  #table(entity) {
    return this.config.get('driverOptions').tables.of(this.#meta(entity));
  }

  #select(entity, where) {
    return this.#table(entity).rows.filter(row => matches(row, where));
  }

  async find(entity, where) {
    const { properties } = this.#meta(entity);
    return this.#select(entity, where).map(row =>
      this.mapResult(
        Object.fromEntries(Object.entries(row).map(([name, value]) => [properties[name].fieldNames[0], value])),
        this.#meta(entity)
      )
    );
  }

  async findOne(entity, where) {
    return (await this.find(entity, where))[0] ?? null;
  }

  async count(entity, where) {
    return this.#select(entity, where).length;
  }

  async nativeInsert(entity, data) {
    const id = this.#table(entity).insert(data);
    return { insertId: id, affectedRows: 1, row: { id }, rows: [{ id }] };
  }

  async nativeInsertMany(entity, list) {
    const results = [];
    for (const data of list) results.push(await this.nativeInsert(entity, data));
    return { ...results.at(-1), affectedRows: results.length, rows: results.flatMap(({ rows }) => rows) };
  }

  async nativeUpdate(entity, where, data) {
    const found = this.#select(entity, where);
    found.forEach(({ id }) => this.#table(entity).update(id, data));
    return { affectedRows: found.length };
  }

  async nativeDelete(entity, where) {
    const found = this.#select(entity, where);
    found.forEach(({ id }) => this.#table(entity).remove(id));
    return { affectedRows: found.length };
  }
}
