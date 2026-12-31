// 檢查網站送來的內容，並轉成帳本用的格式。

function cleanExpense_(data) {
  return {
    date: cleanDate_(data.date),
    item: cleanText_(data.item, 40),
    type: cleanText_(data.type, 20),
    amount: cleanAmount_(data.amount),
    currency: cleanText_(data.currency, 20),
    pay: cleanText_(data.pay, 20),
    payer: cleanText_(data.payer, 40),
    extra: cleanExtra_(data.extra),
    flag: data.flag === true,
    stop: cleanText_(data.stop, 80)
  };
}

function cleanExtra_(extra) {
  if (
    Object.values(Object(extra))
      .concat(extra || {})
      .some(v => typeof v !== 'object') ||
    extra === 0
  )
    throw new Error('網站的版本太舊了，請重新整理。');
  return Object.fromEntries(
    Object.entries(extra || {}).map(([name, e]) => [
      cleanText_(name, 40),
      { amount: cleanAmount_(e.amount), currency: cleanText_(e.currency, 20) }
    ])
  );
}

function cleanRepayment_(data) {
  return {
    date: cleanDate_(data.date),
    from: cleanText_(data.from, 40),
    to: cleanText_(data.to, 40),
    amount: cleanAmount_(data.amount),
    currency: cleanText_(data.currency, 20),
    method: cleanText_(data.method, 20)
  };
}

function cleanAmount_(value) {
  const n = Number(value);
  if (!(n > 0 && n < 100000000)) throw new Error('請填大於 0 的金額。');
  return n;
}

function cleanText_(value, max) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function pick_(value, list) {
  if (!list.includes(value)) throw new Error('有一個選項對不上試算表，請重新整理網頁再試一次。');
  return value;
}

function cleanDate_(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!m) throw new Error('請選哪一天。');
  return m[1] + '/' + Number(m[2]) + '/' + Number(m[3]);
}

function cleanDay_(value) {
  return String(value)
    .split(/[-/]/)
    .map(n => n.padStart(2, '0'))
    .join('-');
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

function sameDay_(value, day) {
  return isDate_(value) && Utilities.formatDate(value, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy/M/d') === day;
}
