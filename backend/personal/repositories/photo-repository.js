const DATABASE = 'split-photos';
const STORE = 'photos';

/** 圖片放在 IndexedDB，localStorage 放不下。 */
export class PhotoRepository {
  #indexedDB;

  constructor(indexedDB) {
    this.#indexedDB = indexedDB;
  }

  get(id) {
    return this.#run('readonly', store => store.get(id)).catch(() => null);
  }

  put(id, blob) {
    return this.#run('readwrite', store => store.put(blob, id));
  }

  remove(id) {
    return this.#run('readwrite', store => store.delete(id)).catch(() => {});
  }

  ids() {
    return this.#run('readonly', store => store.getAllKeys()).catch(() => []);
  }

  clear() {
    return new Promise(resolve => {
      const request = this.#indexedDB.deleteDatabase(DATABASE);
      request.onsuccess = request.onerror = request.onblocked = resolve;
    });
  }

  async #run(mode, work) {
    const database = await this.#open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
  }

  #open() {
    return new Promise((resolve, reject) => {
      const request = this.#indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}
