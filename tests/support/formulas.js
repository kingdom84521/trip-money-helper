/**
 * 假的試算表用的公式計算，只有後端寫出來的那幾個函式，結果跟 Google 試算表一樣。
 * 空白的格子是 null；算出來是空白也是 null。不認得的寫法直接丟錯誤。
 */
const TOKEN =
  /\s*(?:("(?:[^"]|"")*")|'([^']+)'!(\$?[A-Z]+(?:\$?\d+)?)(?::(\$?[A-Z]+))?|(\d+(?:\.\d+)?)|([A-Z]+)(?=\()|([(),&=>]))/y;
const SERIAL_START = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const columnNumber = letters => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
const isBlank = value => value === null || value === undefined || value === '';
const textOf = value => (isBlank(value) ? '' : typeof value === 'boolean' ? String(value).toUpperCase() : String(value));
const isEqual = (a, b) => (isBlank(a) && isBlank(b)) || a === b;

function tokensOf(formula) {
  const tokens = [];
  TOKEN.lastIndex = 1;
  while (TOKEN.lastIndex < formula.length) {
    const at = TOKEN.lastIndex;
    const found = TOKEN.exec(formula);
    if (!found) throw new Error(`看不懂公式：${formula.slice(at, at + 40)}`);
    const [, string, sheet, from, to, number, name, mark] = found;
    if (string) tokens.push({ value: string.slice(1, -1).replaceAll('""', '"') });
    else if (sheet) tokens.push({ sheet, from: from.replaceAll('$', ''), isColumn: Boolean(to) });
    else if (number) tokens.push({ value: Number(number) });
    else tokens.push({ name, mark });
  }
  return tokens;
}

function formatText(value, pattern) {
  if (pattern === 'yyyy/m/d') {
    const day = new Date(SERIAL_START + value * MS_PER_DAY);
    return [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()].join('/');
  }
  const digits = { '#,##0': 0, '#,##0.##': 2 }[pattern];
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

const FUNCTIONS = {
  IF: (test, yes, no) => (test() ? yes() : no()),
  XLOOKUP(key, keys, values) {
    const at = keys().indexOf(key());
    if (at < 0) throw new Error('#N/A');
    return values()[at] ?? null;
  },
  COUNTIF: (values, wanted) => values().filter(value => isEqual(value, wanted())).length,
  TEXTJOIN: (separator, skipsBlank, ...texts) =>
    texts
      .map(text => textOf(text()))
      .filter(text => text || !skipsBlank())
      .join(separator()),
  TEXT: (value, pattern) => formatText(value(), pattern()),
  MOD: (value, by) => value() % by(),
  CHAR: code => String.fromCharCode(code()),
  TRUE: () => true
};

/** read(分頁, 第幾列, 第幾欄) 和 readColumn(分頁, 第幾欄) 拿格子的內容。 */
export function calculate(formula, { read, readColumn }) {
  const tokens = tokensOf(formula.replaceAll('TRUE,', 'TRUE(),'));
  let at = 0;
  const isMark = mark => tokens[at]?.mark === mark;

  function argumentsOf() {
    const list = [];
    at++; // (
    while (!isMark(')')) {
      if (isMark(',')) {
        list.push(() => null);
        at++;
        continue;
      }
      list.push(comparison());
      if (isMark(',')) {
        at++;
        if (isMark(')')) list.push(() => null);
      }
    }
    at++; // )
    return list;
  }

  function term() {
    const token = tokens[at++];
    if ('value' in token) return () => token.value;
    if (token.sheet) {
      const [, letters, row] = /^([A-Z]+)(\d*)$/.exec(token.from);
      const column = columnNumber(letters);
      return token.isColumn ? () => readColumn(token.sheet, column) : () => read(token.sheet, Number(row), column);
    }
    if (!FUNCTIONS[token.name]) throw new Error(`測試用的公式沒有 ${token.name}`);
    const list = argumentsOf();
    return () => FUNCTIONS[token.name](...list);
  }

  function joined() {
    const parts = [term()];
    while (isMark('&')) {
      at++;
      parts.push(term());
    }
    return parts.length === 1 ? parts[0] : () => parts.map(part => textOf(part())).join('');
  }

  function comparison() {
    const left = joined();
    if (!isMark('=') && !isMark('>')) return left;
    const { mark } = tokens[at++];
    const right = joined();
    return mark === '=' ? () => isEqual(left(), right()) : () => left() > right();
  }

  return comparison()();
}
