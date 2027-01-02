import { Expense, Member, Payment, Repayment, Settlement, Share } from '../../models/records.js';
import { Formula } from '../../sheets/formula.js';
import { EXPENSE, MEMBER_COUNT, PAID, REPAY, SETTLE } from '../../database/sources/osaka-layout.js';
import { FixedRows } from './rows.js';

const blanks = count => new Array(count).fill('');
const unchecked = new Array(MEMBER_COUNT).fill(false);

const asCells = contents =>
  contents.map(([column, formula, isDate = false]) => [
    column,
    typeof formula === 'string' && formula ? new Formula(formula, { isDate }) : formula
  ]);

const fieldCells = (formulas, model, id, fields) =>
  fields.map(([column, name]) => [column, formulas.cell(model, id, name), name === 'date']);

const showMember = ({ id }, formulas) => asCells([[SETTLE.NAME, formulas.cell(Member, id, 'name')]]);

/** 每個人一格打勾、兩格多出多少，照「分帳」裡名單的位置。 */
function shareCells(shares, formulas) {
  return unchecked.flatMap((_, slot) => {
    const share = shares.find(({ member }) => member.place === SETTLE.FIRST_ROW + slot);
    const extraAt = EXPENSE.EXTRA + slot * 2;
    return [
      [EXPENSE.MEMBER + slot, share ? formulas.exists(Share, share.id) : false],
      [extraAt, share ? formulas.cell(Share, share.id, 'extra') : ''],
      [extraAt + 1, share ? formulas.cell(Share, share.id, 'extraCurrency') : '']
    ];
  });
}

const showExpense = ({ id, shares }, formulas) =>
  asCells([
    ...fieldCells(formulas, Expense, id, [
      [EXPENSE.DATE, 'date'],
      [EXPENSE.ITEM, 'item'],
      [EXPENSE.TYPE, 'type'],
      [EXPENSE.AMOUNT, 'amount'],
      [EXPENSE.CURRENCY, 'currency'],
      [EXPENSE.PAY, 'pay'],
      [EXPENSE.RATE, 'rate'],
      [EXPENSE.FLAG, 'flag'],
      [EXPENSE.STOP, 'stop']
    ]),
    [EXPENSE.PAYER, formulas.payer(Expense, id)],
    ...shareCells(shares.getItems(), formulas)
  ]);

const showPayment = ({ id }, formulas) =>
  asCells([
    ...fieldCells(formulas, Payment, id, [
      [PAID.DATE, 'date'],
      [PAID.AMOUNT, 'amount'],
      [PAID.CURRENCY, 'currency'],
      [PAID.PAY, 'pay']
    ]),
    [PAID.ORDER, formulas.through(Payment, id, { key: 'expense', target: Expense, name: 'item' })],
    [PAID.NAME, formulas.memberName(Payment, id, 'member')]
  ]);

const showRepayment = ({ id, settlements }, formulas) =>
  asCells([
    ...fieldCells(formulas, Repayment, id, [
      [REPAY.DATE, 'date'],
      [REPAY.AMOUNT, 'amount'],
      [REPAY.CURRENCY, 'currency'],
      [REPAY.RATE, 'rate'],
      [REPAY.METHOD, 'method']
    ]),
    [REPAY.FROM, formulas.memberName(Repayment, id, 'from')],
    [REPAY.TO, formulas.memberName(Repayment, id, 'to')],
    [
      REPAY.ITEMS,
      formulas.settlements(
        Settlement,
        settlements.getItems().map(each => each.id)
      )
    ]
  ]);

const EXPENSE_BLANK = [
  [EXPENSE.DATE, blanks(EXPENSE.RATE)],
  [EXPENSE.PAYER, ['', ...unchecked]],
  [EXPENSE.EXTRA, blanks(MEMBER_COUNT * 2)],
  [EXPENSE.FLAG, [false]],
  [EXPENSE.REMARK, blanks(EXPENSE.STOP - EXPENSE.REMARK + 1)] // 備註、證據、哪一站
];

/** 大阪京都那一份看得到的分頁。格式和公式都先做好了，每一筆只填自己的那幾格。 */
export const osakaView = {
  Member: {
    tab: SETTLE.TAB,
    rows: new FixedRows(SETTLE.FIRST_ROW, [[SETTLE.NAME, ['']]], {
      lastRow: SETTLE.LAST_ROW,
      full: `這一團最多 ${MEMBER_COUNT} 個人，已經滿了。`
    }),
    cells: showMember
  },
  Expense: { tab: EXPENSE.TAB, rows: new FixedRows(EXPENSE.FIRST_ROW, EXPENSE_BLANK), cells: showExpense },
  Payment: { tab: PAID.TAB, rows: new FixedRows(PAID.FIRST_ROW, [[PAID.DATE, blanks(PAID.PAY)]]), cells: showPayment },
  Repayment: {
    tab: REPAY.TAB,
    rows: new FixedRows(REPAY.FIRST_ROW, [
      [REPAY.DATE, blanks(REPAY.RATE)],
      [REPAY.METHOD, blanks(2)] // 怎麼給和結哪幾筆
    ]),
    cells: showRepayment
  }
};
