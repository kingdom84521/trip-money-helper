/** 手機裡的儲存空間（localStorage）。無痕模式可能不給存，存不了就只留在這次打開的畫面。 */
export class LocalDatabase {
  #storage;
  #prefix;

  constructor(storage, prefix = 'split_') {
    this.#storage = storage;
    this.#prefix = prefix;
  }

  readText(name) {
    try {
      return this.#storage.getItem(this.#prefix + name) || '';
    } catch {
      return '';
    }
  }

  writeText(name, value) {
    try {
      this.#storage.setItem(this.#prefix + name, value);
    } catch {
      /* 存不了也要能繼續用 */
    }
  }

  read(name, fallback) {
    try {
      return JSON.parse(this.readText(name)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  write(name, value) {
    this.writeText(name, JSON.stringify(value));
  }

  remove(name) {
    try {
      this.#storage.removeItem(this.#prefix + name);
    } catch {
      /* 刪不掉也不影響 */
    }
  }

  clear() {
    try {
      Object.keys(this.#storage)
        .filter(key => key.startsWith(this.#prefix))
        .forEach(key => this.#storage.removeItem(key));
    } catch {
      /* 清不掉就算了 */
    }
  }
}
