// 連接使用者自己的 Google 試算表。只要求 drive.file 這個權限，所以只碰得到這個網站自己建立的檔案。
// 同步的規則：
//   每一團分成私人和公開兩份試算表。檔案和分頁上都有看不見的標記，所以可以改名字、換順序。
//   一列是一筆消費，用「網站代號」認出是哪一筆，所以可以排序、換欄位順序、自己加欄位。
//   只改內容有變的那幾列，自己在試算表改的格子不會每次都被蓋掉。
//   只有「只有我」的團的行程是在試算表填的，每次同步都會讀回來（page.read）。
//   「網站備份」存這筆的完整內容，換手機或瀏覽器清掉資料時，連接同一份試算表就會帶回來。
const GOOGLE = {
  CLIENT: '411746910999-23og4i0jllhbevq2rqln809s1eun5130.apps.googleusercontent.com', // 公開的代號，不是密碼
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  MARK: 'tripSplit', ID: '網站代號', BACKUP: '網站備份'
};
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const DRIVE = 'https://www.googleapis.com/drive/v3/';

const parsed = (k, other) => { try { return JSON.parse(store.get(k)) || other; } catch (e) { return other; } };
let link = parsed('split_google', {}); // { on, token, until, email, files: { 哪一團: 檔案 }, tabs: { 哪一團的哪一頁: { sheet, sent } }, removed, gone, turned, at }
const saveLink = () => store.set('split_google', JSON.stringify(link));
const connected = () => Boolean(link.on || link.file);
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

// ----- 每一團的試算表 -----
// 私人的一份放我的花費和代購，只有自己看得到。「只有我」的團另外有公開的一份，只放行程，可以分享給別人。
// 一起的團，公開的是大家共用的那一份（由它自己的 Apps Script 讀寫），這裡只管私人的。
// 檔案上有看不見的標記（appProperties）：trip 是哪一團，公開的後面多一個 OPEN；was 是變成一起的團之前的代號。
const OPEN = ':open';
let file = '', listed = false, settled = {}; // 正在同步的那一份；這次打開網頁有沒有找過檔案；每一團上次同步時的內容
let seen = {}; // 每一份試算表有哪些分頁。記著就不用每次都先問一次
const props = (trip, was) => ({ tripSplit: 'solo', trip, ...(was && { was }) });
const newFile = (name, appProperties) => api(DRIVE + 'files?fields=id', 'POST', { name, mimeType: 'application/vnd.google-apps.spreadsheet', appProperties }).then(f => f.id);
const setFile = (id, body) => api(DRIVE + 'files/' + id + '?fields=id', 'PATCH', body);
// 找這個網站以前建立過的試算表
async function listFiles(book) {
  const q = "appProperties has { key='tripSplit' and value='solo' } and trashed=false";
  const all = (await api(DRIVE + 'files?' + new URLSearchParams({ q, orderBy: 'createdTime', pageSize: 1000, fields: 'files(id,appProperties)' }))).files, found = {};
  link.was = [];
  all.forEach(f => { const at = f.appProperties || {}; if (at.trip && !found[at.trip]) found[at.trip] = f.id; if (at.was) link.was.push(at.was); });
  // 記得但是沒找到的：剛建立的要過幾秒才找得到，丟到垃圾桶的就當作沒有了
  for (const [id, old] of Object.entries(link.files || {})) if (!found[id] && !await fileGone(old)) found[id] = old;
  link.files = found; saveLink();
  for (const f of all.filter(x => !(x.appProperties || {}).trip)) await splitOld(f.id, book);
  // 「只有我」的團在別支手機開的，也帶過來
  for (const id of Object.keys(link.files).filter(x => x.startsWith('solo-') && !x.endsWith(OPEN) && !(link.gone || []).includes(x) && !book.trips().some(t => t.id === x))) {
    file = link.files[id];
    const main = (await readTabs()).find(t => t.about && t.about.solo);
    if (main) book.addSolo(main.about);
  }
  if (!link.email) try { link.email = (await api(DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress; } catch (e) { /* 只是下次少選一次帳號 */ }
  link.on = true; delete link.file; listed = true;
  saveLink();
}
// 以前所有的團放在同一份，拆成一團一份。第一團留在原本那份，其他的整個分頁複製到新的一份，自己加的欄位和格式都會留著
async function splitOld(old, book) {
  file = old;
  const tabs = await readTabs(), owner = t => (t.about ? String(t.about.id).split(':')[0] : ''), ids = [...new Set(tabs.map(owner).filter(Boolean))];
  const tripOfId = id => book.trips().find(t => book.idOf(t) === id);
  const about = id => { const main = tabs.find(t => t.about && t.about.id === id) || tabs.find(t => owner(t) === id) || {}, t = tripOfId(id); return { title: t ? t.title : (main.about && main.about.title) || main.title || '旅行', solo: id.startsWith('solo-') }; };
  const rename = (tab, sheetId, id) => { // 分頁名稱沒有自己改過，才換成新的
    const base = about(id).title, part = String(tab.about.id).split(':')[1] || '';
    return tab.title === base || tab.title.startsWith(base + ' ') ? [{ updateSheetProperties: { properties: { sheetId, title: book.tabName(part, about(id).solo) }, fields: 'title' } }] : [];
  };
  const free = ids.filter(id => !link.files[id]), stay = ids.length ? free[0] : (book.trips().find(t => !link.files[book.idOf(t)] && book.pages(t).some(p => p.lines().length)) || {}).id;
  if (!stay) return;
  const first = ids.length ? stay : book.idOf(book.trips().find(t => t.id === stay));
  for (const id of free.slice(1)) {
    const mine = tabs.filter(t => owner(t) === id), made = await newFile(book.fileName(about(id), false), { tripSplit: 'making' }), work = [];
    for (const tab of mine) {
      const copy = await api(SHEETS + old + '/sheets/' + tab.sheet + ':copyTo', 'POST', { destinationSpreadsheetId: made });
      work.push({ tab, sheetId: copy.sheetId });
    }
    file = made;
    const now = await readTabs();
    await change(work.flatMap(w => rename(w.tab, w.sheetId, id).concat((now.find(t => t.sheet === w.sheetId) || {}).about ? [] : markTab(w.sheetId, w.tab.about)))
      .concat(now.filter(t => !work.some(w => w.sheetId === t.sheet)).map(t => ({ deleteSheet: { sheetId: t.sheet } }))));
    await setFile(made, { appProperties: props(id) }); // 都複製好了才算數
    link.files[id] = made; saveLink();
    file = old;
    await change(mine.map(t => ({ deleteSheet: { sheetId: t.sheet } })));
  }
  const names = tabs.filter(t => owner(t) === first).flatMap(t => rename(t, t.sheet, first));
  if (names.length) await change(names);
  await setFile(old, { name: book.fileName(about(first), false), appProperties: props(first) });
  link.files[first] = old; saveLink();
}
// 以前行程跟花費放在同一份：把行程搬到公開的那一份。沒有東西要搬就回傳 false
async function movePlan(t, book) {
  const id = book.idOf(t), old = link.files[id];
  if (!old) return false;
  file = old;
  const plan = (await readTabs()).find(x => x.about && x.about.id === id + ':plan');
  if (!plan) return false;
  const made = await newFile(book.fileName(t, true), { tripSplit: 'making' });
  const copy = await api(SHEETS + old + '/sheets/' + plan.sheet + ':copyTo', 'POST', { destinationSpreadsheetId: made });
  file = made;
  const now = await readTabs();
  await change([{ updateSheetProperties: { properties: { sheetId: copy.sheetId, title: plan.title }, fields: 'title' } }]
    .concat((now.find(x => x.sheet === copy.sheetId) || {}).about ? [] : markTab(copy.sheetId, plan.about))
    .concat(now.filter(x => x.sheet !== copy.sheetId).map(x => ({ deleteSheet: { sheetId: x.sheet } }))));
  await setFile(made, { appProperties: props(id + OPEN) }); // 都複製好了才算數
  link.files[id + OPEN] = made; saveLink();
  file = old;
  await change([{ deleteSheet: { sheetId: plan.sheet } }]);
  await setFile(old, { name: book.fileName(t, false) });
  return true;
}
// 「只有我」的團變成一起的團：私人的那一份繼續用，把分頁的標記換成新的。公開的那一份就是大家共用的，之後由它的 Apps Script 讀寫
async function takeTurn(id, tabs) {
  const was = Object.keys(link.turned || {}).find(k => link.turned[k] === id);
  if (!was) return;
  delete seen[file];
  const own = tabs.filter(t => t.about && String(t.about.id).split(':')[0] === was), work = [];
  own.forEach(t => {
    const part = String(t.about.id).split(':')[1], about = { id: id + (part ? ':' + part : '') };
    work.push({ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId: t.mark } } } });
    if (part !== 'plan') work.push(markTab(t.sheet, about));
    t.about = part === 'plan' ? null : about;
  });
  if (work.length) await change(work);
  await setFile(file, { appProperties: props(id, was) });
  if (link.files[was + OPEN]) await setFile(link.files[was + OPEN], { appProperties: props(id + ':group') });
  if ((link.folders || {})[was]) { await setFile(link.folders[was], { appProperties: { photos: id } }); link.folders[id] = link.folders[was]; delete link.folders[was]; }
  delete link.files[was + OPEN];
  delete link.turned[was]; saveLink();
}
const change = requests => api(SHEETS + file + ':batchUpdate', 'POST', { requests });
async function readTabs() {
  const info = await api(SHEETS + file + '?fields=' + encodeURIComponent('sheets(properties(sheetId,title,gridProperties.rowCount),developerMetadata(metadataId,metadataKey,metadataValue))'));
  return info.sheets.map(s => {
    const mark = (s.developerMetadata || []).find(m => m.metadataKey === GOOGLE.MARK);
    let about = null;
    try { about = mark && JSON.parse(mark.metadataValue); } catch (e) { /* 看不懂就當作不是我們的 */ }
    return { sheet: s.properties.sheetId, title: s.properties.title, height: s.properties.gridProperties.rowCount, about, mark: about && mark.metadataId };
  });
}
// 一次讀完一份試算表裡所有網站的分頁，內容放在每一頁的 rows。
// 所有使用者共用同一個讀取次數的上限，所以平常每一份只讀一次。分頁多了、少了，才重新問有哪些分頁
async function readFile() {
  for (const fresh of seen[file] ? [false, true] : [true]) {
    const tabs = fresh ? await readTabs() : seen[file], ours = tabs.filter(t => t.about);
    if (fresh && !ours.length) return tabs;
    const find = more => ({ developerMetadataLookup: more });
    const { valueRanges = [] } = await api(SHEETS + file + '/values:batchGetByDataFilter', 'POST', {
      valueRenderOption: 'UNFORMATTED_VALUE', dataFilters: [find({ metadataKey: GOOGLE.MARK })].concat(ours.map(t => find({ metadataId: t.mark }))) });
    const got = valueRanges.map(({ valueRange, dataFilters = [] }) => {
      const at = /^(.*)!A1:[A-Z]+(\d+)$/.exec(valueRange.range), marks = dataFilters.map(f => (f.developerMetadataLookup || {}).metadataId);
      return { tab: ours.find(t => marks.includes(t.mark)), at, rows: valueRange.values || [] };
    });
    if (got.length !== ours.length || got.some(g => !g.tab || !g.at) || new Set(got.map(g => g.tab)).size !== ours.length) continue;
    got.forEach(g => Object.assign(g.tab, { title: g.at[1].replace(/^'(.*)'$/, '$1').replace(/''/g, "'"), height: Number(g.at[2]), rows: g.rows }));
    return (seen[file] = tabs);
  }
  delete seen[file];
  throw Object.assign(new Error('Google 試算表暫時沒有回應，等一下會再試。'), { again: true });
}
const rangeOf = tab => "'" + tab.title.replace(/'/g, "''") + "'!";
const readRows = async tab => (await api(SHEETS + file + '/values/' + encodeURIComponent(rangeOf(tab) + 'A1:AZ') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [];
const markTab = (sheetId, about) => ({ createDeveloperMetadata: { developerMetadata: { metadataKey: GOOGLE.MARK, metadataValue: JSON.stringify(about), location: { sheetId }, visibility: 'DOCUMENT' } } });
const headCell = t => ({ userEnteredValue: { stringValue: t }, userEnteredFormat: { backgroundColor: { red: 0.114, green: 0.247, blue: 0.447 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE' } });
// 找這一團的分頁，沒有就建一個。回傳 { tab, rows, old }
async function prepareTab(tabs, title, about, headers, main) {
  const found = tabs.find(t => t.about && t.about.id === about.id);
  if (found) return { tab: found, rows: found.rows || await readRows(found) };
  delete seen[file]; // 要多一個分頁，下次重新問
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
    try { await book.before(); } catch (e) { if (e.status === 401) throw e; } // 圖片存不上去，不影響其他的紀錄
    // 剛建立的試算表，Google 有時候要過幾秒才準備好，所以先自己再試幾次。每次都從頭讀，不會重複寫
    for (let wait = 1000; ; wait *= 2) {
      try { return await syncOnce(book); } catch (e) {
        seen = {}; // 可能寫到一半
        if (!e.again || wait > 8000 || !navigator.onLine) throw e;
        await new Promise(ok => setTimeout(ok, wait));
      }
    }
  } catch (e) {
    if (e.status === 404) listed = false; // 可能有一份試算表被刪掉了，下次重新找
    syncError = e.message;
    return false;
  } finally { syncing = false; }
}
async function fileGone(id) {
  try { return (await api(DRIVE + 'files/' + id + '?fields=trashed')).trashed; } catch (e) { if (e.status === 404) return true; throw e; }
}
async function syncOnce(book) {
  link.tabs = link.tabs || {}; link.removed = link.removed || []; delete link.sent;
  const removed = link.removed.slice(), pagesIn = (t, open) => book.pages(t).filter(p => Boolean(p.open) === open);
  const needs = (t, open) => pagesIn(t, open).some(p => p.always || p.lines().length), keyOfFile = (t, open) => book.idOf(t) + (open ? OPEN : '');
  if (!listed || book.trips().some(t => [false, true].some(open => needs(t, open) && !link.files[keyOfFile(t, open)]) && !link.was.includes(t.id))) await listFiles(book);
  for (const id of (link.gone || []).flatMap(x => [x, x + OPEN])) { // 刪掉的團，把它的試算表丟到垃圾桶，30 天內還救得回來
    if (link.files[id]) await setFile(link.files[id], { trashed: true });
    delete link.files[id];
    if ((link.folders || {})[id]) { await setFile(link.folders[id], { trashed: true }); delete link.folders[id]; }
  }
  link.gone = [];
  for (const t of book.trips()) {
    const id = book.idOf(t), content = () => JSON.stringify(book.pages(t).map(p => p.lines()));
    if (link.was.includes(t.id)) continue; // 在別支手機變成一起的團了
    const made = [false, true].every(open => !needs(t, open) || link.files[keyOfFile(t, open)]);
    if (made && !book.isOpen(t) && !removed.length && settled[id] === content()) continue; // 沒有打開、內容也沒變的團，不用一直讀
    for (const open of [false, true]) {
      const key = keyOfFile(t, open);
      if (!link.files[key]) {
        if (!needs(t, open)) continue;
        if (!open || !await movePlan(t, book)) {
          link.files[key] = await newFile(book.fileName(t, open), props(key));
          pagesIn(t, open).forEach(p => { delete link.tabs[p.key]; }); // 新的一份是空的，全部重新寫
          if (!open) delete link.tabs[t.id + ':overview'];
          saveLink();
        }
      }
      file = link.files[key];
      const tabs = await readFile();
      if (!open) await takeTurn(id, tabs);
      for (const page of pagesIn(t, open)) await syncTab(page, book.loaded(t), tabs, removed);
      if (!open) await addOverview(t, book, tabs);
    }
    settled[id] = content();
  }
  link.removed = link.removed.filter(id => !removed.includes(id));
  link.at = Date.now(); syncError = '';
  saveLink();
  return true;
}
// 私人的那一份最前面放總覽，全部是公式，會跟著我的花費和代購變。只建一次，自己改掉或刪掉都不會再動
async function addOverview(t, book, tabs) {
  const key = t.id + ':overview', id = book.idOf(t) + ':overview', there = tabs.find(x => x.about && x.about.id === id);
  if (there || link.tabs[key]) { if (there) link.tabs[key] = { sheet: there.sheet }; return; }
  delete seen[file];
  const heads = {}, of = part => tabs.find(x => x.about && x.about.id === book.idOf(t) + part);
  for (const part of ['', ':buy']) heads[part] = ((await readRows(of(part)))[0] || []).map(String);
  let title = '總覽', n = 1;
  while (tabs.some(x => x.title === title)) title = '總覽 ' + ++n;
  const sheetId = 1 + Math.floor(Math.random() * 2e9), rows = book.overview(t, (part, name) => { const i = heads[part].indexOf(name); return i < 0 ? '' : letter(i); }, part => rangeOf(of(part)));
  const value = v => (v === '' ? {} : { userEnteredValue: v[0] === '=' ? { formulaValue: v } : { stringValue: v } });
  await change([
    { addSheet: { properties: { sheetId, title, index: 0 } } }, markTab(sheetId, { id }),
    { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue', rows: rows.map(r => ({ values: r.map(value) })) } },
    { repeatCell: { range: { sheetId, startColumnIndex: 1, endColumnIndex: 3 }, cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { repeatCell: { range: { sheetId, startColumnIndex: 5, endColumnIndex: 7 }, cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { repeatCell: { range: { sheetId, startColumnIndex: 4, endColumnIndex: 5 }, cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy/m/d' }, horizontalAlignment: 'LEFT' } }, fields: 'userEnteredFormat(numberFormat,horizontalAlignment)' } },
    ...[0, 5].map(r => ({ repeatCell: { range: { sheetId, startRowIndex: r, endRowIndex: r + 1 }, cell: { userEnteredFormat: headCell('').userEnteredFormat }, fields: 'userEnteredFormat(backgroundColor,textFormat,wrapStrategy,verticalAlignment)' } })),
    { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 160 }, fields: 'pixelSize' } }
  ]);
  tabs.push({ sheet: sheetId, title, about: { id } });
  link.tabs[key] = { sheet: sheetId }; saveLink();
}
// lines 是 [{ id, cells: { 欄位名稱: 內容 }, after }]，after 是新的一列要插在哪一列下面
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
  // 要緊接在某一列下面的，先插入空白的一列
  const gaps = [];
  lines.filter(l => l.after && !rowOf[l.id] && before[l.id] === undefined && rowOf[l.after]).forEach(l => {
    const at = rowOf[l.after];
    gaps.push({ insertDimension: { range: { sheetId, dimension: 'ROWS', startIndex: at, endIndex: at + 1 }, inheritFromBefore: true } });
    Object.keys(rowOf).forEach(id => { if (rowOf[id] > at) rowOf[id]++; });
    rowOf[l.id] = at + 1;
    rows.splice(at, 0, []); tab.height++;
  });
  if (gaps.length) await change(gaps);
  // 先在現有內容的下面加新的，再改舊的
  let next = Math.max(1, rows.length);
  lines.forEach(l => {
    const text = JSON.stringify(l.cells);
    sent[l.id] = text;
    if (before[l.id] === text) return; // 沒有變。自己在試算表刪掉的那一列也不會再寫回去
    if (before[l.id] === undefined && rowOf[l.id] && l.cells[GOOGLE.BACKUP] && rows[rowOf[l.id] - 1][backupAt] === l.cells[GOOGLE.BACKUP]) return; // 剛從試算表帶回來的
    const row = rowOf[l.id] || ++next;
    const all = { ...l.cells, [GOOGLE.ID]: l.id };
    names.forEach((n, i) => { if (n in all) writes.push({ range: rangeOf(tab) + letter(i) + row, values: [[cell(all[n])]] }); });
  });
  if (next > tab.height) await change([{ appendDimension: { sheetId, dimension: 'ROWS', length: next - tab.height + 200 } }]);
  if (writes.length) await api(SHEETS + file + '/values:batchUpdate', 'POST', { valueInputOption: 'USER_ENTERED', data: writes });
  // 刪掉的、換到別團的、團裡已經沒有的
  const extra = removed.concat(Object.keys(before).filter(id => !(id in sent) && (loaded || !id.startsWith('g:'))));
  const drop = [...new Set(extra)].map(id => rowOf[id]).filter(Boolean).sort((a, b) => b - a);
  if (drop.length) await change(drop.map(r => ({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: r - 1, endIndex: r } } })));
  link.tabs[page.key] = { sheet: sheetId, sent, headers: page.headers };
  saveLink();
}
