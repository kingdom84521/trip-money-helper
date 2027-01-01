/** 試算表沒有改過的話，算過的就不用再算一次。 */
export class Memo {
  #workbook;
  #known = new Map();

  constructor(workbook) {
    this.#workbook = workbook;
  }

  of(name, work) {
    const { version } = this.#workbook;
    const known = this.#known.get(name);
    if (known?.version === version) return known.value;
    const value = work();
    this.#known.set(name, { version, value });
    return value;
  }
}
