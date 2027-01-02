import { Expense, Member, Payment, Repayment, TO_SHOW } from '../../models/records.js';
import { Formulas } from './formulas.js';

const SHOWN = [Member, Expense, Payment, Repayment];

/**
 * 大家在試算表看得到的樣子。資料存進資料表的時候，MikroORM 會叫這裡：
 * 新的一筆就在看得到的分頁放一列公式，拿掉就把那一列收掉。改內容不用做事，公式自己會變。
 * layout 是 { 種類: { tab, rows, cells(entity, formulas, sheet) => [[第幾欄, 內容]] } }，見 new-trip-view 和 osaka-view。
 */
export class SheetView {
  #workbook;
  #layout;

  constructor({ workbook, layout }) {
    this.#workbook = workbook;
    this.#layout = layout;
  }

  getSubscribedEntities() {
    return SHOWN;
  }

  beforeCreate(event) {
    this.#place(event);
  }

  /** 別的地方直接寫進資料表的，原本沒有排在哪一列。 */
  beforeUpdate(event) {
    if (event.entity.place === TO_SHOW) this.#place(event);
  }

  #place({ entity, em }) {
    if (entity.place) return;
    const { tab, rows } = this.#areaOf(entity);
    const taken = this.#allOf(em, entity.constructor).map(({ place }) => place);
    entity.place = rows.next(taken.filter(Boolean), this.#workbook.sheet(tab).rowCount);
  }

  /** 先收掉看得到的那一列，再刪資料，畫面才不會有一瞬間查不到。 */
  onFlush({ em, uow }) {
    const gone = uow.getChangeSets().filter(({ type, entity }) => type === 'delete' && SHOWN.includes(entity.constructor));
    for (const model of SHOWN) {
      const removed = gone.filter(({ entity }) => entity.constructor === model).map(({ entity }) => entity);
      if (removed.length) this.#withdraw(model, removed, { em, uow });
    }
  }

  afterFlush({ em, uow }) {
    const formulas = new Formulas(em.getMetadata());
    uow
      .getChangeSets()
      .filter(({ type, entity }) => type !== 'delete' && SHOWN.includes(entity.constructor))
      .filter(({ originalEntity }) => !originalEntity?.place)
      .forEach(({ entity }) => this.show(entity, formulas));
  }

  show(entity, formulas) {
    const { tab, cells } = this.#areaOf(entity);
    const sheet = this.#workbook.sheet(tab);
    sheet.writeCells(entity.place, cells(entity, formulas, sheet));
  }

  #withdraw(model, removed, { em, uow }) {
    const { tab, rows } = this.#layout[model.name];
    const places = removed.map(({ place }) => place).sort((a, b) => b - a);
    places.forEach(place => rows.clear(this.#workbook.sheet(tab), place));
    this.#allOf(em, model)
      .filter(entity => entity.place && !removed.includes(entity))
      .forEach(entity => {
        const place = rows.moved(entity.place, places);
        if (place === entity.place) return;
        entity.place = place;
        uow.computeChangeSet(entity);
      });
  }

  #areaOf(entity) {
    return this.#layout[entity.constructor.name];
  }

  #allOf(em, model) {
    return [...em.getUnitOfWork().getIdentityMap().getStore(em.getMetadata().get(model)).values()];
  }
}
