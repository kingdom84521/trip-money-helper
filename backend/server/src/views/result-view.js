import { Formula } from '../sheets/formula.js';
import { debtsFrom } from '../ledger/debts.js';
import { showMoney, tinyOf } from '../ledger/terms.js';

const WIDTH = 10;
const DEBT_COLUMN = 7;

/** 左邊放每個人的總結，右邊放誰要給誰多少。 */
function lineOf(left, right = []) {
  const line = new Array(WIDTH).fill('');
  line.splice(0, left.length, ...left);
  line.splice(DEBT_COLUMN - 1, right.length, ...right);
  return line;
}

function personCells([name, { paid, share, back, home: rest }], home) {
  const left =
    Math.abs(rest) < tinyOf(home) ? '已經打平' : `${rest > 0 ? '可以收回' : '還要給'} ${showMoney(Math.abs(rest), home)}`;
  return [name, ...[paid, share, back].map(amount => showMoney(amount, home)), left];
}

const debtCells = ({ from, to, amounts }, { home, there }) => [
  from,
  to,
  showMoney(amounts[home.name], home),
  there ? `或 ${showMoney(amounts[there.name], there)}` : ''
];

function notesOf({ total, waiting, skipped }, home) {
  const skippedText = `這幾列資料不完整，沒有算進去：${skipped.join('、')}。只缺匯率的話，打開網站就會補上。`;
  return [
    `總花費 ${showMoney(total, home)}`,
    waiting.length && `等大家認領，還沒算進去：${waiting.join('、')}`,
    skipped.length && skippedText
  ].filter(Boolean);
}

function linesOf(balance, setting) {
  const people = Object.entries(balance.people).map(person => personCells(person, setting.home));
  const debts = debtsFrom(balance.people, setting).map(debt => debtCells(debt, setting));
  const height = Math.max(people.length, debts.length, 1);
  const table = Array.from({ length: height }, (_, i) => lineOf(people[i] ?? [], debts[i]));
  return [...table, lineOf([]), ...notesOf(balance, setting.home).map(note => lineOf([note]))];
}

const ROWS = 100;
const FIRST_ROW = 2;

/** 存結果的資料表，和大家看得到的分頁。 */
export const RESULT = Object.freeze({
  TABLE: '資料_結果',
  TAB: '分帳結果',
  HEADERS: Array.from({ length: WIDTH }, (_, i) => `欄${i + 1}`)
});

/** 看得到的「分帳結果」每一格都去資料表拿同一格。開團的時候做好，之後不用再碰。 */
export function showResult(workbook) {
  const sheet = workbook.sheet(RESULT.TAB);
  for (let row = FIRST_ROW; row < FIRST_ROW + ROWS; row++) {
    const cells = Array.from({ length: WIDTH }, (_, at) => `'${RESULT.TABLE}'!${String.fromCharCode(65 + at)}${row}`);
    sheet.write(
      row,
      1,
      cells.map(cell => new Formula(`=IF(${cell}="",,${cell})`))
    );
  }
}

/** 把結果存進資料表，讓不開網站的人在試算表也看得到。跟原本一樣的列就不寫。 */
export function saveResult(workbook, ledger) {
  const sheet = workbook.sheet(RESULT.TABLE);
  const lines = linesOf(ledger.balance(), ledger.currencies).slice(0, ROWS);
  const height = Math.max(lines.length, sheet.lastRow - 1);
  for (let i = 0; i < height; i++) {
    const line = lines[i] ?? lineOf([]);
    if (!line.every((text, at) => sheet.value(i + FIRST_ROW, at + 1) === text)) sheet.write(i + FIRST_ROW, 1, line);
  }
}
