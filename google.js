// 連接使用者自己的 Google 試算表。只要求 drive.file 這個權限，所以只碰得到這個網站自己建立的檔案。
// 同步的規則：
//   一團有三個分頁（我的花費、行程、代購），分頁上有看不見的標記記著是哪一團，所以分頁可以改名字、換順序。
//   一列是一筆消費，用「網站代號」認出是哪一筆，所以可以排序、換欄位順序、自己加欄位。
//   只改內容有變的那幾列，自己在試算表改的格子不會每次都被蓋掉。
//   只有「只有我」的團的行程是在試算表填的，每次同步都會讀回來（page.read）。
//   「網站備份」存這筆的完整內容，換手機或瀏覽器清掉資料時，連接同一份試算表就會帶回來。
const GOOGLE = {
  CLIENT: '411746910999-23og4i0jllhbevq2rqln809s1eun5130.apps.googleusercontent.com', // 公開的代號，不是密碼
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  TITLE: '我的旅行花費', MARK: 'tripSplit', ID: '網站代號', BACKUP: '網站備份'
};
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const DRIVE = 'https://www.googleapis.com/drive/v3/';

const parsed = (k, other) => { try { return JSON.parse(store.get(k)) || other; } catch (e) { return other; } };
let link = parsed('split_google', {}); // { token, until, email, file, tabs: { 哪一團: { sheet, sent } }, removed, gone, at }
const saveLink = () => store.set('split_google', JSON.stringify(link));
const connected = () => Boolean(link.file);
const tokenLeft = () => (link.until || 0) - Date.now();
let syncing = false, syncError = '';

let loading = null;
function loadGoogle() { // 要在按下按鈕之前先載好，不然瀏覽器會擋掉跳出來的視窗
  loading = loading || new Promise((ok, no) => {
    const tag = h('script', { src: 'https://accounts.google.com/gsi/client', async: '' });
    tag.onload = ok;
    tag.onerror = () => { loading = null; tag.remove(); no(); };
    document.head.append(tag);
  });
  loading.catch(() => {});
  return loading;
}
function takeToken(t) {
  if (!t.access_token || !String(t.scope).includes(GOOGLE.SCOPE)) throw new Error('沒有允許，所以還不能同步。');
  link.token = t.access_token;
  link.until = Date.now() + Number(t.expires_in) * 1000;
  saveLink();
}
// 要在按下按鈕時呼叫。更新權限時，Google 的視窗會自己關掉
function askGoogle() {
  return new Promise((ok, no) => {
    if (!window.google || !google.accounts) return no(new Error('Google 還沒載入好，請再按一次。'));
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE.CLIENT, scope: GOOGLE.SCOPE, prompt: '', login_hint: link.email || undefined,
      callback: t => { try { takeToken(t); ok(); } catch (e) { no(e); } },
      error_callback: e => {
        if (e.type === 'popup_failed_to_open' && !connected()) return leaveToGoogle(); // 不能跳出視窗的瀏覽器，改成整頁過去再回來
        no(new Error(e.type === 'popup_closed' ? '還沒連接，請再按一次。' : '打不開 Google 的視窗，請再按一次。'));
      }
    }).requestAccessToken();
  });
}
function leaveToGoogle() {
  const state = newId();
  store.set('split_google_state', state);
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: GOOGLE.CLIENT, redirect_uri: location.origin + location.pathname, response_type: 'token', scope: GOOGLE.SCOPE, state });
}
function backFromGoogle() { // 整頁回來時，權限寫在網址的 # 後面
  const at = new URLSearchParams(location.hash.slice(1)), state = store.get('split_google_state');
  if (!at.get('state') || !state || at.get('state') !== state) return false;
  store.set('split_google_state', '');
  history.replaceState(null, '', location.pathname);
  try { takeToken(Object.fromEntries(at)); } catch (e) { error = e.message; }
  return true;
}

async function api(url, method, body) {
  let res;
  try {
    res = await fetch(url, { method: method || 'GET', headers: { Authorization: 'Bearer ' + link.token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  } catch (e) { throw Object.assign(new Error('現在連不上，請看一下網路。'), { again: true }); }
  if (res.ok) return res.json();
  if (res.status === 401) { link.until = 0; saveLink(); }
  throw Object.assign(new Error(res.status === 401 ? '要重新連接。' : 'Google 試算表暫時沒有回應，等一下會再試。'), { status: res.status, again: res.status !== 401 });
}

// 找以前建立過的那一份，沒有才開新的
async function findFile() {
  const q = "appProperties has { key='tripSplit' and value='solo' } and trashed=false";
  const found = (await api(DRIVE + 'files?' + new URLSearchParams({ q, orderBy: 'createdTime', fields: 'files(id)' }))).files[0];
  const file = found || await api(DRIVE + 'files?fields=id', 'POST', { name: GOOGLE.TITLE, mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { tripSplit: 'solo' } });
  link.file = file.id; link.tabs = {}; link.removed = link.removed || [];
  try { link.email = (await api(DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress; } catch (e) { /* 只是下次少選一次帳號 */ }
  saveLink();
}
const change = requests => api(SHEETS + link.file + ':batchUpdate', 'POST', { requests });
async function readTabs() {
  const info = await api(SHEETS + link.file + '?fields=' + encodeURIComponent('sheets(properties(sheetId,title,gridProperties.rowCount),developerMetadata(metadataKey,metadataValue))'));
  return info.sheets.map(s => {
    const mark = (s.developerMetadata || []).find(m => m.metadataKey === GOOGLE.MARK);
    let about = null;
    try { about = mark && JSON.parse(mark.metadataValue); } catch (e) { /* 看不懂就當作不是我們的 */ }
    return { sheet: s.properties.sheetId, title: s.properties.title, height: s.properties.gridProperties.rowCount, about };
  });
}
const rangeOf = tab => "'" + tab.title.replace(/'/g, "''") + "'!";
const readRows = async tab => (await api(SHEETS + link.file + '/values/' + encodeURIComponent(rangeOf(tab) + 'A1:AZ') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [];
const markTab = (sheetId, about) => ({ createDeveloperMetadata: { developerMetadata: { metadataKey: GOOGLE.MARK, metadataValue: JSON.stringify(about), location: { sheetId }, visibility: 'DOCUMENT' } } });
const headCell = t => ({ userEnteredValue: { stringValue: t }, userEnteredFormat: { backgroundColor: { red: 0.114, green: 0.247, blue: 0.447 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE' } });
// 找這一團的分頁，沒有就建一個。回傳 { tab, rows, old }
async function prepareTab(tabs, title, about, headers, main) {
  const found = tabs.find(t => t.about && t.about.id === about.id);
  if (found) return { tab: found, rows: await readRows(found) };
  let name = title, n = 1;
  while (tabs.some(t => t.title === name)) name = title + ' ' + ++n;
  const first = tabs.find(t => t.sheet === 0 && !t.about), rows = first ? await readRows(first) : [];
  if (first && main && !about.solo && rows.length && rows[0].includes(GOOGLE.ID)) { // 以前所有的團都放在同一個分頁，把它變成這一團的
    const extra = rows[0].indexOf('哪一團'), sheetId = first.sheet;
    await change([{ updateSheetProperties: { properties: { sheetId, title: name }, fields: 'title' } }, markTab(sheetId, about)]
      .concat(extra < 0 ? [] : { deleteDimension: { range: { sheetId, dimension: 'COLUMNS', startIndex: extra, endIndex: extra + 1 } } }));
    Object.assign(first, { title: name, about });
    return { tab: first, rows: await readRows(first), old: true };
  }
  const tab = first && !rows.length ? first : { sheet: 1 + Math.floor(Math.random() * 2e9), height: 1000 }, sheetId = tab.sheet, last = headers.length;
  const properties = { sheetId, title: name, gridProperties: { frozenRowCount: 1 } };
  await change([
    tab === first ? { updateSheetProperties: { properties, fields: 'title,gridProperties.frozenRowCount' } } : { addSheet: { properties } },
    markTab(sheetId, about),
    { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue,userEnteredFormat(backgroundColor,textFormat,wrapStrategy,verticalAlignment)',
      rows: [{ values: headers.map(headCell) }] } },
    { repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 200 }, fields: 'pixelSize' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: last - 2, endIndex: last }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } }
  ]);
  Object.assign(tab, { title: name, about });
  if (tab !== first) tabs.push(tab);
  return { tab, rows: [headers] };
}
const letter = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26);
const cell = v => (typeof v === 'string' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v) ? "'" + v : v); // 前面加單引號，試算表才不會把文字當成公式

// book 告訴這裡有哪些團、每一團要寫什麼（見 solo.js 的 BOOK）
async function syncSheet(book) {
  if (syncing || !link.token || tokenLeft() < 10000) return false;
  syncing = true;
  try {
    // 剛建立的試算表，Google 有時候要過幾秒才準備好，所以先自己再試幾次。每次都從頭讀，不會重複寫
    for (let wait = 1000; ; wait *= 2) {
      try { return await syncOnce(book); } catch (e) {
        if (!e.again || wait > 8000 || !navigator.onLine) throw e;
        await new Promise(ok => setTimeout(ok, wait));
      }
    }
  } catch (e) {
    if (e.status === 404 && await fileGone()) { link.file = ''; link.tabs = {}; saveLink(); } // 那份試算表被刪掉了，下次開新的
    syncError = e.message;
    return false;
  } finally { syncing = false; }
}
async function fileGone() {
  try { await api(DRIVE + 'files/' + link.file + '?fields=id'); return false; } catch (e) { return e.status === 404; }
}
async function syncOnce(book) {
  if (!link.file) await findFile();
  link.tabs = link.tabs || {}; link.removed = link.removed || []; delete link.sent;
  const tabs = await readTabs(), removed = link.removed.slice(), gone = (link.gone || []).slice();
  // 刪掉的團，連分頁一起刪。試算表至少要留一個分頁，只剩它的時候就先留著
  for (const id of gone) {
    for (const tab of tabs.filter(t => t.about && String(t.about.id).split(':')[0] === id)) {
      if (tabs.length > 1) { await change([{ deleteSheet: { sheetId: tab.sheet } }]); tabs.splice(tabs.indexOf(tab), 1); }
    }
  }
  // 「只有我」的團在別支手機開的，也帶過來
  tabs.filter(t => t.about && t.about.solo && !gone.includes(t.about.id) && !book.trips().some(x => x.id === t.about.id)).forEach(t => book.addSolo(t.about));
  for (const t of book.trips()) for (const page of book.pages(t)) await syncTab(page, book.loaded(t), tabs, removed);
  link.removed = link.removed.filter(id => !removed.includes(id));
  link.gone = (link.gone || []).filter(id => tabs.some(t => t.about && t.about.id === id));
  link.at = Date.now(); syncError = '';
  saveLink();
  return true;
}
// lines 是 [{ id, cells: { 欄位名稱: 內容 } }]
async function syncTab(page, loaded, tabs, removed) {
  const about = page.about;
  if (!tabs.some(x => x.about && x.about.id === about.id) && !page.always && !page.lines().length) return; // 還沒有東西就先不建分頁
  const { tab, rows, old } = await prepareTab(tabs, page.title, about, page.headers.concat(GOOGLE.ID, GOOGLE.BACKUP), page.first);
  const names = (rows[0] || []).map(String), idAt = names.indexOf(GOOGLE.ID), backupAt = names.indexOf(GOOGLE.BACKUP), sheetId = tab.sheet;
  if (idAt < 0 || backupAt < 0) throw new Error('試算表「' + tab.title + '」分頁的「' + GOOGLE.ID + '」或「' + GOOGLE.BACKUP + '」欄不見了，請把它復原。');
  // 網站更新後多出來的欄位，加在最右邊。加過一次就記著，自己刪掉的不會再加回來
  const known = (link.tabs[page.key] || {}).headers || [], more = page.headers.filter(n => !names.includes(n) && !known.includes(n));
  if (more.length) {
    await change([{ updateCells: { start: { sheetId, rowIndex: 0, columnIndex: names.length }, fields: 'userEnteredValue,userEnteredFormat(backgroundColor,textFormat,wrapStrategy,verticalAlignment)', rows: [{ values: more.map(headCell) }] } }]);
    names.push(...more);
  }
  page.bring(rows.slice(1).filter(r => r[backupAt] && !removed.includes(r[idAt])).map(r => { try { return JSON.parse(r[backupAt]); } catch (e) { return null; } }).filter(Boolean));
  const rowOf = {};
  rows.forEach((r, i) => { if (i && r[idAt]) rowOf[r[idAt]] = i + 1; });
  const before = old ? Object.fromEntries(Object.keys(rowOf).map(id => [id, ''])) : (link.tabs[page.key] || {}).sent || {};
  if (page.read) page.read(names, rows.slice(1), Object.keys(before));
  const lines = page.lines(), writes = [], sent = {};
  // 先在現有內容的下面加新的，再改舊的
  let next = Math.max(1, rows.length);
  lines.forEach(l => {
    const text = JSON.stringify(l.cells);
    sent[l.id] = text;
    if (before[l.id] === text) return; // 沒有變。自己在試算表刪掉的那一列也不會再寫回去
    if (rowOf[l.id] && l.cells[GOOGLE.BACKUP] && rows[rowOf[l.id] - 1][backupAt] === l.cells[GOOGLE.BACKUP]) return; // 剛從試算表帶回來的
    const row = rowOf[l.id] || ++next;
    const all = { ...l.cells, [GOOGLE.ID]: l.id };
    names.forEach((n, i) => { if (n in all) writes.push({ range: rangeOf(tab) + letter(i) + row, values: [[cell(all[n])]] }); });
  });
  if (next > tab.height) await change([{ appendDimension: { sheetId, dimension: 'ROWS', length: next - tab.height + 200 } }]);
  if (writes.length) await api(SHEETS + link.file + '/values:batchUpdate', 'POST', { valueInputOption: 'USER_ENTERED', data: writes });
  // 刪掉的、換到別團的、團裡已經沒有的
  const extra = removed.concat(Object.keys(before).filter(id => !(id in sent) && (loaded || !id.startsWith('g:'))));
  const drop = [...new Set(extra)].map(id => rowOf[id]).filter(Boolean).sort((a, b) => b - a);
  if (drop.length) await change(drop.map(r => ({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: r - 1, endIndex: r } } })));
  link.tabs[page.key] = { sheet: sheetId, sent, headers: page.headers };
  saveLink();
}
