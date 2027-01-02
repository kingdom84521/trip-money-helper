import { Member } from '../../models/records.js';
import { columnsOf } from '../../database/data-table.js';

const letterOf = index => (index < 26 ? '' : letterOf(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26));
const quoted = text => `"${text.replaceAll('"', '""')}"`;
/** 空白的就真的空白，不然會被當成 0，或被算進有內容的格子。 */
const orBlank = value => `IF(${value}="",,${value})`;
const orEmpty = value => `IF(${value}="","",${value})`;

/** 試算表的公式：用代號去資料表查一筆。看得到的分頁全部用這些公式，所以資料表改了，畫面就跟著變。 */
export class Formulas {
  #metadata;

  constructor(metadata) {
    this.#metadata = metadata;
  }

  /** 一筆的某一欄。 */
  cell(model, id, name) {
    return `=${orBlank(this.#find(model, id, name))}`;
  }

  /** 一筆的某一欄寫的是成員的代號，顯示他的名字。 */
  memberName(model, id, name) {
    return `=${this.#nameOf(this.#find(model, id, name))}`;
  }

  /** 誰先付。沒有人先付的話，顯示是怎麼結的。 */
  payer(model, id) {
    const payer = this.#find(model, id, 'payer');
    return `=IF(${payer}="",${this.#find(model, id, 'settling')},${this.#nameOf(payer)})`;
  }

  /** 付款的那一筆消費叫什麼。 */
  through(model, id, { key, target, name }) {
    return `=${orBlank(this.#find(target, this.#find(model, id, key), name))}`;
  }

  exists(model, id) {
    return `=COUNTIF(${this.#column(model, 'id')},${id})>0`;
  }

  names(ids) {
    return this.#joined(
      '、',
      ids.map(id => this.#nameOf(id))
    );
  }

  /** 「小明 3000 日圓、小華 500 台幣」。沒有多出的人不寫。 */
  extras(model, shares) {
    const textOf = ({ id, member }) => {
      const extra = this.#find(model, id, 'extra');
      return `IF(${extra}="","",${this.#nameOf(member)}&" "&${extra}&" "&${this.#find(model, id, 'extraCurrency')})`;
    };
    return this.#joined('、', shares.map(textOf));
  }

  /** 一行一筆，例如「2027/2/21 晚餐 1,000 日圓」。 */
  settlements(model, ids) {
    const textOf = id => {
      const [date, item, amount, currency] = ['date', 'item', 'amount', 'currency'].map(name => this.#find(model, id, name));
      const money = `TEXT(${amount},IF(MOD(${amount},1)=0,"#,##0","#,##0.##"))`;
      return `TEXT(${date},"yyyy/m/d")&" "&${item}&" "&${money}&" "&${currency}`;
    };
    return this.#joined('\n', ids.map(textOf));
  }

  #joined(separator, texts) {
    if (!texts.length) return '';
    const mark = separator === '\n' ? 'CHAR(10)' : quoted(separator);
    return `=${orEmpty(`TEXTJOIN(${mark},TRUE,${texts.join(',')})`)}`;
  }

  #nameOf(id) {
    return this.#find(Member, id, 'name');
  }

  #find(model, id, name) {
    return `XLOOKUP(${id},${this.#column(model, 'id')},${this.#column(model, name)})`;
  }

  #column(model, name) {
    const meta = this.#metadata.find(model);
    const letter = letterOf(columnsOf(meta).findIndex(column => column.name === name));
    return `'${meta.tableName}'!$${letter}:$${letter}`;
  }
}
