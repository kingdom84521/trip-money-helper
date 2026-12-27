// 連接使用者自己的 Google 試算表。只要求 drive.file 這個權限，所以只碰得到這個網站自己建立的檔案。
// 同步的規則：
//   一列是一筆消費，用「網站代號」認出是哪一筆，所以可以排序、換欄位順序、自己加欄位。
//   只改內容有變的那幾列，自己在試算表改的格子不會每次都被蓋掉。
//   「網站備份」存這筆的完整內容，換手機或瀏覽器清掉資料時，連接同一份試算表就會帶回來。
const GOOGLE = {
  CLIENT: '411746910999-23og4i0jllhbevq2rqln809s1eun5130.apps.googleusercontent.com', // 公開的代號，不是密碼
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  TITLE: '我的旅行花費', TAB: '花費', TAB_ID: 0, ID: '網站代號', BACKUP: '網站備份'
};
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const DRIVE = 'https://www.googleapis.com/drive/v3/';

const parsed = (k, other) => { try { return JSON.parse(store.get(k)) || other; } catch (e) { return other; } };
let link = parsed('split_google', {}); // { token, until, email, file, sent, removed, at }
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
  link.file = file.id; link.sent = {}; link.removed = link.removed || [];
  try { link.email = (await api(DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress; } catch (e) { /* 只是下次少選一次帳號 */ }
  saveLink();
}
async function prepareTab(headers) {
  const info = await api(SHEETS + link.file + '?fields=sheets.properties(sheetId,title,gridProperties.rowCount)');
  const tab = info.sheets.find(s => s.properties.sheetId === GOOGLE.TAB_ID);
  const title = tab ? tab.properties.title : GOOGLE.TAB;
  const range = "'" + title.replace(/'/g, "''") + "'!";
  const rows = tab ? (await api(SHEETS + link.file + '/values/' + encodeURIComponent(range + 'A1:AZ') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [] : [];
  if (rows.length) return { range, rows, height: tab.properties.gridProperties.rowCount };
  const last = headers.length, hidden = { sheetId: GOOGLE.TAB_ID, dimension: 'COLUMNS', startIndex: last - 2, endIndex: last };
  await api(SHEETS + link.file + ':batchUpdate', 'POST', { requests: [
    tab ? { updateSheetProperties: { properties: { sheetId: GOOGLE.TAB_ID, title: GOOGLE.TAB, gridProperties: { frozenRowCount: 1 } }, fields: 'title,gridProperties.frozenRowCount' } }
      : { addSheet: { properties: { sheetId: GOOGLE.TAB_ID, title: GOOGLE.TAB, gridProperties: { frozenRowCount: 1 } } } },
    { updateCells: { start: { sheetId: GOOGLE.TAB_ID, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue,userEnteredFormat(backgroundColor,textFormat,wrapStrategy,verticalAlignment)',
      rows: [{ values: headers.map(t => ({ userEnteredValue: { stringValue: t }, userEnteredFormat: { backgroundColor: { red: 0.114, green: 0.247, blue: 0.447 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE' } })) }] } },
    { repeatCell: { range: { sheetId: GOOGLE.TAB_ID, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { updateDimensionProperties: { range: { sheetId: GOOGLE.TAB_ID, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 200 }, fields: 'pixelSize' } },
    { updateDimensionProperties: { range: hidden, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } }
  ] });
  return { range: "'" + GOOGLE.TAB + "'!", rows: [headers], height: tab ? tab.properties.gridProperties.rowCount : 1000 };
}
const letter = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26);
const cell = v => (typeof v === 'string' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v) ? "'" + v : v); // 前面加單引號，試算表才不會把文字當成公式

// lines 是 [{ id, cells: { 欄位名稱: 內容 } }]，bring 用來收下試算表裡有、手機沒有的紀錄
async function syncSheet(headers, makeLines, bring) {
  if (syncing || !link.token || tokenLeft() < 10000) return false;
  syncing = true;
  try {
    // 剛建立的試算表，Google 有時候要過幾秒才準備好，所以先自己再試幾次。每次都從頭讀，不會重複寫
    for (let wait = 1000; ; wait *= 2) {
      try { return await syncOnce(headers, makeLines, bring); } catch (e) {
        if (!e.again || wait > 8000 || !navigator.onLine) throw e;
        await new Promise(ok => setTimeout(ok, wait));
      }
    }
  } catch (e) {
    if (e.status === 404 && await fileGone()) { link.file = ''; link.sent = {}; saveLink(); } // 那份試算表被刪掉了，下次開新的
    syncError = e.message;
    return false;
  } finally { syncing = false; }
}
async function fileGone() {
  try { await api(DRIVE + 'files/' + link.file + '?fields=id'); return false; } catch (e) { return e.status === 404; }
}
async function syncOnce(headers, makeLines, bring) {
  if (!link.file) await findFile();
  const at = await prepareTab(headers.concat(GOOGLE.ID, GOOGLE.BACKUP));
  const names = at.rows[0].map(String), idAt = names.indexOf(GOOGLE.ID), backupAt = names.indexOf(GOOGLE.BACKUP);
  if (idAt < 0 || backupAt < 0) throw new Error('試算表的「' + GOOGLE.ID + '」或「' + GOOGLE.BACKUP + '」欄不見了，請把它復原。');
  bring(at.rows.slice(1).filter(r => r[backupAt] && !link.removed.includes(r[idAt])).map(r => { try { return JSON.parse(r[backupAt]); } catch (e) { return null; } }).filter(Boolean));
  const rowOf = {};
  at.rows.forEach((r, i) => { if (i && r[idAt]) rowOf[r[idAt]] = i + 1; });
  const lines = makeLines(), writes = [], sent = {};
  // 先在現有內容的下面加新的，再改舊的
  let next = at.rows.length;
  lines.forEach(l => {
    const text = JSON.stringify(l.cells);
    sent[l.id] = text;
    if (link.sent[l.id] === text) return; // 沒有變。自己在試算表刪掉的那一列也不會再寫回去
    if (rowOf[l.id] && l.cells[GOOGLE.BACKUP] && at.rows[rowOf[l.id] - 1][backupAt] === l.cells[GOOGLE.BACKUP]) return; // 剛從試算表帶回來的
    const row = rowOf[l.id] || ++next;
    const all = { ...l.cells, [GOOGLE.ID]: l.id };
    names.forEach((n, i) => { if (n in all) writes.push({ range: at.range + letter(i) + row, values: [[cell(all[n])]] }); });
  });
  if (next > at.height) await api(SHEETS + link.file + ':batchUpdate', 'POST', { requests: [{ appendDimension: { sheetId: GOOGLE.TAB_ID, dimension: 'ROWS', length: next - at.height + 200 } }] });
  if (writes.length) await api(SHEETS + link.file + '/values:batchUpdate', 'POST', { valueInputOption: 'USER_ENTERED', data: writes });
  const removed = link.removed.slice();
  const gone = removed.concat(Object.keys(link.sent).filter(id => !(id in sent) && !keepsRow(id))).map(id => rowOf[id]).filter(Boolean).sort((a, b) => b - a);
  if (gone.length) await api(SHEETS + link.file + ':batchUpdate', 'POST', { requests: gone.map(r => ({ deleteDimension: { range: { sheetId: GOOGLE.TAB_ID, dimension: 'ROWS', startIndex: r - 1, endIndex: r } } })) });
  link.removed = link.removed.filter(id => !removed.includes(id)); link.sent = sent; link.at = Date.now(); syncError = '';
  saveLink();
  return true;
}
