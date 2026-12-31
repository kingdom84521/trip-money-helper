// 還沒排進行程的餐廳和活動。兩種帳本都用同樣的分頁，沒有這些分頁就回傳 []。
const WISH_SHEETS = { 想去的餐廳: '餐廳', 想去的活動: '活動' };

function ledgerWishes_() {
  return Object.entries(WISH_SHEETS).flatMap(([title, column]) => {
    const sheet = SpreadsheetApp.getActive().getSheetByName(title);
    if (!sheet || sheet.getLastRow() < 2) return [];
    const range = sheet.getDataRange();
    const values = range.getDisplayValues();
    const formulas = range.getFormulas();
    const names = values[0];
    const nameAt = names.indexOf(column);
    const cityAt = names.indexOf('城市');
    const mapAt = names.indexOf('地圖連結');
    if (nameAt < 0) return [];
    return values
      .map((row, i) => ({
        name: row[nameAt].trim(),
        city: cityAt < 0 ? '' : row[cityAt].trim(),
        map: mapAt < 0 ? '' : (/https?:\/\/[^"]+/.exec(formulas[i][mapAt] || row[mapAt]) || [''])[0]
      }))
      .filter((wish, i) => i && wish.name);
  });
}
