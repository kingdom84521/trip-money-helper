const SHEETS = { 想去的餐廳: '餐廳', 想去的活動: '活動' };
export const WISH_TABS = Object.keys(SHEETS);

/** 還沒排進行程的餐廳和活動。兩種帳本都用同樣的分頁，沒有這些分頁就是空的。 */
export const readWishes = workbook =>
  Object.entries(SHEETS).flatMap(([title, header]) => {
    const sheet = workbook.sheet(title);
    if (!sheet) return [];
    const names = Array.from({ length: sheet.width }, (_, i) => sheet.text(1, i + 1));
    const columnOf = name => names.indexOf(name) + 1;
    const [name, city, map] = [header, '城市', '地圖連結'].map(columnOf);
    if (!name) return [];
    return Array.from({ length: Math.max(0, sheet.lastRow - 1) }, (_, i) => i + 2)
      .map(row => ({
        name: sheet.text(row, name).trim(),
        city: city ? sheet.text(row, city).trim() : '',
        map: map ? sheet.link(row, map) : ''
      }))
      .filter(wish => wish.name);
  });
