/** 要寫進格子的公式。一般的文字就算用等號開頭也是文字，只有這個才是公式。isDate 是結果要用日期的樣子顯示。 */
export class Formula {
  constructor(text, { isDate = false } = {}) {
    this.formula = text;
    this.isDate = isDate;
  }
}
