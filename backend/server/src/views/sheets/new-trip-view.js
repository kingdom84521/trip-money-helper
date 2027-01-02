import { Expense, Member, Payment, Repayment, Settlement, Share } from '../../models/records.js';
import { Formula } from '../../sheets/formula.js';
import { Table } from '../../sheets/table.js';
import { TAB } from '../../database/sources/new-trip-layout.js';
import { PackedRows } from './rows.js';

const FIRST_ROW = 2;

/** 照第一列的欄位名稱找在第幾欄，所以欄位可以換順序。contents 是 { 欄位: 公式 }。 */
function inColumns(sheet, contents, dates = ['日期']) {
  const table = new Table(sheet, Object.keys(contents));
  return Object.entries(contents).map(([header, formula]) => [
    table.columnOf(header),
    formula && new Formula(formula, { isDate: dates.includes(header) })
  ]);
}

const cellsFrom = (formulas, model, id, names) =>
  Object.fromEntries(Object.entries(names).map(([header, name]) => [header, formulas.cell(model, id, name)]));

const showExpense = ({ id, shares }, formulas, sheet) => {
  const all = shares.getItems().map(share => ({ id: share.id, member: share.member.id }));
  return inColumns(sheet, {
    ...cellsFrom(formulas, Expense, id, {
      日期: 'date',
      項目: 'item',
      類別: 'type',
      金額: 'amount',
      幣別: 'currency',
      付款方式: 'pay',
      匯率: 'rate',
      匯率來源: 'rateSource',
      有人要多出: 'flag',
      哪一站: 'stop'
    }),
    誰先付: formulas.payer(Expense, id),
    誰要一起分: formulas.names(all.map(({ member }) => member)),
    誰多出多少: formulas.extras(Share, all)
  });
};

const showPayment = ({ id }, formulas, sheet) =>
  inColumns(sheet, {
    ...cellsFrom(formulas, Payment, id, { 日期: 'date', 金額: 'amount', 幣別: 'currency', 付款方式: 'pay' }),
    訂單: formulas.through(Payment, id, { key: 'expense', target: Expense, name: 'item' }),
    誰付: formulas.memberName(Payment, id, 'member')
  });

const showRepayment = ({ id, settlements }, formulas, sheet) =>
  inColumns(sheet, {
    ...cellsFrom(formulas, Repayment, id, {
      日期: 'date',
      金額: 'amount',
      幣別: 'currency',
      匯率: 'rate',
      匯率來源: 'rateSource',
      怎麼給: 'method'
    }),
    誰給: formulas.memberName(Repayment, id, 'from'),
    給誰: formulas.memberName(Repayment, id, 'to'),
    結哪幾筆: formulas.settlements(
      Settlement,
      settlements.getItems().map(each => each.id)
    )
  });

const showMember = ({ id }, formulas, sheet) => inColumns(sheet, { 成員: formulas.cell(Member, id, 'name') });

/** 新的旅行看得到的分頁。 */
export const newTripView = {
  Member: { tab: TAB.SETTING, rows: new PackedRows(FIRST_ROW), cells: showMember },
  Expense: { tab: TAB.EXPENSE, rows: new PackedRows(FIRST_ROW), cells: showExpense },
  Payment: { tab: TAB.PAID, rows: new PackedRows(FIRST_ROW), cells: showPayment },
  Repayment: { tab: TAB.REPAY, rows: new PackedRows(FIRST_ROW), cells: showRepayment }
};
