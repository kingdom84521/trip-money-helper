// 單人團：自己的花費、退稅、我的團。資料存在這支手機，每分鐘同步到自己的 Google 試算表（見 google.js）
// 一起的團裡跟自己有關的消費，會從那一團的資料自動帶過來，不用記兩次。
const GUIDE = 'https://github.com/kingdom84521/trip-split#開始一趟新的旅行';
const START = { names: [], types: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'], currencies: [{ name: '日圓', unit: '日圓', digits: 0 }, { name: '台幣', unit: '元', digits: 0 }], rates: {}, rateNames: {}, debts: [], orders: [] };
const YEN = '日圓', LIMIT = 5000; // 同一家店同一天，未稅滿 5,000 日圓才能退稅
const TAXES = ['10%', '8%', '兩種都有'];

let records = parsed('split_solo', []);
let edit = null, quick = null, got = null, sure = false, later = store.get('split_later') === '1', joining = '';
const saveRecords = () => store.set('split_solo', JSON.stringify(records));
const stateOf = t => (t ? parsed('split_state_' + t.id, null) : null);
const myTrips = () => trips().filter(t => t.me && stateOf(t));
const tripOf = r => trips().find(t => t.id === r.trip);
function put(r) { r.at = Date.now(); records = records.filter(x => x.id !== r.id).concat(r); saveRecords(); }

// 幣別、類別和匯率用最近打開的那一團的
function soloData() {
  const from = stateOf(trips()[0]);
  return from ? { ...START, names: from.names, types: from.types, currencies: from.currencies, rates: from.rates, rateNames: from.rateNames } : START;
}
const foreign = () => data.currencies[0].name;
const home = () => (data.currencies[1] || data.currencies[0]).name;
const cash = money;
// 換成外幣和本國幣兩種數字。rate 是 1 塊外幣換多少本國幣，沒有就是 0
const both = (n, currency, rate, out) => (currency === out ? { out: n, home: rate ? n * rate : null } : { out: rate ? n / rate : null, home: n });
const rateOf = r => r.rate || data.rates[r.pay] || 0;
const day = d => { const [y, m, n] = d.split('-').map(Number); return m + '/' + n + '（' + '日一二三四五六'[new Date(y, m - 1, n).getDay()] + '）'; };

// ----- 退稅 -----
const yen = r => { const m = both(num(r.amount), r.currency, rateOf(r), r.out || foreign()); return (r.out || foreign()) === YEN ? m.out || 0 : 0; };
function taxParts(r) { // 付的是含稅價，拆成未稅和稅
  const all = yen(r), low = r.tax === '8%' ? all : r.tax === '兩種都有' ? Math.min(all, num(r.low)) : 0;
  const tax = Math.floor((all - low) * 10 / 110 + low * 8 / 108);
  return { net: all - tax, tax };
}
function refundOf(r) {
  const { net, tax } = taxParts(r);
  return Math.max(0, Math.floor(tax - (r.feeUnit === '%' ? net * num(r.fee) / 100 : num(r.fee))));
}
const shopKey = r => r.date + ' ' + r.store.trim();
// 同一家店同一天算在一起
function shops() {
  const all = {};
  records.filter(r => r.refund && r.store.trim() && num(r.amount)).forEach(r => { (all[shopKey(r)] = all[shopKey(r)] || { key: shopKey(r), date: r.date, store: r.store.trim(), list: [] }).list.push(r); });
  return Object.values(all).map(s => {
    const net = s.list.reduce((t, r) => t + taxParts(r).net, 0), left = LIMIT - net;
    const state = left > 0 ? '未達門檻' : s.list.every(r => r.got !== undefined) ? '已收到' : s.list.every(r => r.customs) ? '海關已確認' : '等海關確認';
    return { ...s, left, state, paid: s.list.reduce((t, r) => t + yen(r), 0), back: s.list.reduce((t, r) => t + (r.got !== undefined ? r.got : refundOf(r)), 0) };
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
}
const shopState = r => { const s = shops().find(x => x.key === shopKey(r)); return s ? s.state : '待填'; };

// ----- 自己付了多少、分擔多少 -----
// o 是團裡的一筆消費，算出來的數字是那筆消費的幣別。還沒分攤的，分擔是 null
function mineOf(o, me, state) {
  const out = state.currencies[0].name;
  const same = e => (e.currency === o.currency ? e.amount : e.currency === out ? e.amount * o.rate : e.amount / o.rate);
  const more = Object.values(o.extra).reduce((t, e) => t + same(e), 0);
  const share = !o.share.includes(me) ? 0 : (o.amount - more) / o.share.length + (o.extra[me] ? same(o.extra[me]) : 0);
  const paid = o.payer === me ? o.amount : o.payer === EVERYONE ? o.payments.filter(p => p.name === me).reduce((t, p) => t + same(p), 0) : state.names.includes(o.payer) || o.open ? 0 : share;
  return { paid, share: o.open ? null : share };
}
const isMine = (o, ref) => o.item === ref.item && o.date === ref.date && Math.abs(o.amount - ref.amount) < 0.001;
// 畫面和試算表共用的清單：自己記的，加上團裡跟自己有關的
function entries() {
  const list = [], taken = {};
  records.forEach(r => {
    const amount = num(r.amount), state = r.opened && stateOf(tripOf(r)), t = tripOf(r);
    let paid = !r.split || r.paid === '全部' ? amount : r.paid === '還沒付' ? 0 : partOf(r), share = r.split ? null : amount, back = r.got !== undefined ? r.got : 0;
    const o = state && (state.spends || []).find(x => isMine(x, r.opened) && !(taken[t.id] || []).includes(x.row));
    if (o) {
      (taken[t.id] = taken[t.id] || []).push(o.row);
      const m = mineOf(o, t.me, state);
      share = m.share;
      if (r.opened.payer === EVERYONE || r.opened.open) paid = m.paid;
      if (r.opened.amount < amount - 0.001) back = 0; // 退的錢已經從大家要分的金額扣掉了
    }
    list.push({ id: r.id, r, date: r.date, item: r.item, type: r.type, amount, currency: r.currency, pay: r.pay, rate: (o && o.rate) || rateOf(r), out: r.out || foreign(), paid, share, back, group: (r.split || r.own) && t ? t.title : '', split: r.split, open: r.split && (!o || o.open) });
  });
  myTrips().forEach(t => {
    const state = stateOf(t), seen = {};
    (state.spends || []).filter(o => !(taken[t.id] || []).includes(o.row)).forEach(o => {
      const m = mineOf(o, t.me, state);
      if (!m.paid && !m.share && !(o.open && o.share.includes(t.me))) return;
      const key = 'g:' + t.id.slice(-10) + ':' + o.date + ':' + o.item + ':' + o.amount;
      seen[key] = (seen[key] || 0) + 1;
      list.push({ id: key + ':' + seen[key], date: o.date, item: o.item, type: o.type, amount: o.amount, currency: o.currency, pay: o.pay, rate: o.rate, out: state.currencies[0].name, paid: m.paid, share: m.share, back: 0, group: t.title, split: true, open: o.open,
        payer: o.payer === EVERYONE ? '' : o.payer === t.me ? '我' : state.names.includes(o.payer) ? o.payer : '' });
    });
  });
  return list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
const partOf = r => { const c = r.mineCurrency || r.currency; if (c === r.currency) return num(r.mine); const m = both(num(r.mine), c, rateOf(r), r.out || foreign()); return (r.currency === (r.out || foreign()) ? m.out : m.home) || 0; };
// 我花了多少：還沒開放分攤的，先算自己付的
function spent() {
  const now = data.rates['現金'] || 0;
  return entries().reduce((t, e) => {
    const m = both(e.share === null ? e.paid : e.share, e.currency, e.rate, e.out);
    const n = e.out === foreign() ? m.out : m.home !== null && now ? m.home / now : null;
    if (n === null) t.missing++; else t.sum += n - (e.out === foreign() ? e.back : 0);
    return t;
  }, { sum: 0, missing: 0 });
}
const missingOf = r => [!r.item.trim() && '名稱待填', r.split && !r.opened && '還沒開放分攤', r.refund && !r.store.trim() && '退稅待填'].filter(Boolean);

// ----- 同步 -----
const COLUMNS = () => ['日期', '買了什麼', '類別', '金額', '幣別', '怎麼付', '匯率', '我付的（' + foreign() + '）', '我付的（' + home() + '）', '我分擔的（' + foreign() + '）', '我分擔的（' + home() + '）', '哪一團', '店名', '稅率', '預計退稅', '退稅進度', '收到的退稅'];
function sheetLines() {
  const headers = COLUMNS(), r2 = n => (n === null || n === undefined ? '' : Math.round(n * 100) / 100);
  return entries().map(e => {
    const paid = both(e.paid, e.currency, e.rate, e.out), share = e.share === null ? { out: null, home: null } : both(e.share, e.currency, e.rate, e.out), r = e.r, tax = r && r.refund;
    const values = [e.date, e.item, e.type, e.amount, e.currency, e.pay, e.rate || '', r2(paid.out), r2(paid.home), r2(share.out), r2(share.home), e.group, tax ? r.store : '', tax ? r.tax : '', tax ? refundOf(r) : '', tax ? shopState(r) : '', r && r.got !== undefined ? r.got : ''];
    return { id: e.id, cells: { ...Object.fromEntries(headers.map((n, i) => [n, values[i]])), [GOOGLE.BACKUP]: r ? JSON.stringify(r) : '' } };
  });
}
const keepsRow = id => !id.startsWith('g:') || !myTrips().some(t => id.startsWith('g:' + t.id.slice(-10) + ':') && stateOf(t).spends);
function bring(found) { // 試算表裡有、手機沒有，或是比較新的
  let changed = false;
  found.filter(r => r && r.id && r.date).forEach(r => {
    const old = records.find(x => x.id === r.id);
    if (old && old.at >= r.at) return;
    records = records.filter(x => x.id !== r.id).concat(r);
    changed = true;
  });
  if (changed) saveRecords();
}
async function syncNow() {
  const at = data; // 團的畫面用的是別的資料，算完再換回來
  const own = work => { const now = data; data = soloData(); try { return work(); } finally { data = now; } };
  const done = await syncSheet(own(COLUMNS), () => own(sheetLines), bring);
  if (at === data && ['solo', 'groups'].includes(view) && !busy) draw(true);
  return done;
}
let synced = '';
setInterval(() => {
  if (document.hidden || !connected()) return;
  const text = JSON.stringify([records, link.removed, myTrips().map(t => stateOf(t).spends)]);
  if (text === synced) { if (view === 'solo') draw(true); return; }
  syncNow().then(ok => { if (ok) synced = text; });
}, 60000);
const connect = () => send(async () => { await askGoogle(); if (!await syncNow() && syncError) throw new Error(syncError); view = 'solo'; });
// 記東西的時候順便更新快過期的權限
function renew() { if (connected() && tokenLeft() < 300000 && navigator.onLine) askGoogle().then(syncNow).catch(() => { syncError = '要重新連接。'; if (view === 'solo') draw(true); }); }
function syncText() {
  if (!connected()) return '只存在這支手機';
  if (syncing) return '同步中';
  const n = Math.floor((Date.now() - (link.at || 0)) / 60000);
  return tokenLeft() < 0 || syncError ? '重新連接' : n < 1 ? '剛剛同步' : n < 60 ? n + ' 分鐘前同步' : Math.floor(n / 60) + ' 小時前同步';
}

// ----- 進入單人團的畫面 -----
function solo(name) {
  trip = null; data = soloData(); notice = ''; error = ''; sure = false; got = null;
  history.replaceState(null, '', location.pathname);
  document.title = '旅行分帳';
  loadGoogle();
  go(name === 'solo' && !connected() && !later ? 'connect' : name);
}
async function refreshTrips() { // 把每一團換成最新的，自己分擔的金額才會對
  await Promise.all(trips().filter(t => !trip || t.id !== trip.id).map(t => callTrip(t, 'webLoad').catch(() => {})));
  if (!trip) { data = soloData(); if (['solo', 'groups'].includes(view) && !busy) draw(true); }
}
const topLinks = (...list) => h('div', { class: 'links' }, list.map(([text, to]) => h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => solo(to) }, text)));

// ----- 我的團 -----
function groupsView() {
  const t = spent(), waiting = s => (s.orders || []).filter(o => o.open).length;
  const card = (name, sub, tag, ...buttons) => h('section', { class: 'box' }, h('div', { class: 'line' }, h('b', {}, name), tag), sub && h('span', { class: 'muted' }, sub), h('div', { class: 'pair' }, buttons));
  const button = (text, onclick) => h('button', { type: 'button', class: 'small', disabled: busy, onclick }, text);
  return [h('header', {}, h('h1', {}, '我的團')),
    h('main', {}, errorBox(), notice && h('p', { class: 'note' }, notice),
      h('h2', {}, '自己的'),
      card('單人團', '我花了 ' + cash(t.sum, foreign()), h('span', { class: 'tag calm' }, syncText()), button('打開', () => solo('solo'))),
      trips().length > 0 && h('h2', {}, '一起的'),
      trips().map(at => { const s = stateOf(at); return card(at.title || '還沒讀到名稱的旅行', s && s.names.length + ' 個人', s && waiting(s) > 0 && h('span', { class: 'tag' }, waiting(s) + ' 筆待認領'),
        button('打開', () => open(at)), button('分享這團', () => share(at))); })),
    h('footer', {}, h('button', { type: 'button', class: 'half back', onclick: () => go('join') }, '加入別人的團'),
      h('button', { type: 'button', class: 'go half', onclick: () => window.open(GUIDE, '_blank', 'noopener') }, '開新的團'))];
}
async function share(at) {
  const url = location.origin + location.pathname + '?s=' + at.id + '&k=' + encodeURIComponent(at.key);
  try {
    if (navigator.share) return await navigator.share({ title: at.title, url });
    await navigator.clipboard.writeText(url);
    notice = '已經複製網址。';
  } catch (e) { if (e.name === 'AbortError') return; notice = url; }
  draw(true);
}
function joinView() {
  const input = h('input', { id: 'url', class: 'text', autocomplete: 'off', placeholder: 'https://', value: joining });
  input.addEventListener('input', () => { joining = input.value; });
  return [h('header', {}, h('h1', {}, '加入別人的團'), topLinks(['我的團', 'groups'])),
    h('main', {}, h('div', { class: 'field' }, h('label', { for: 'url' }, '網址'), input), errorBox()),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      const found = readTrip(joining.replace(/^[^?]*/, ''));
      if (!found) { error = '這個網址不完整，請整串複製再貼一次。'; draw(true); return; }
      joining = ''; open(found);
    } }, '加入'))];
}

// ----- 連接試算表 -----
function connectView() {
  return [h('header', {}, h('h1', {}, '單人團'), topLinks(['我的團', 'groups'])),
    h('main', {}, errorBox(), h('section', { class: 'box' }, h('h2', {}, '連接 Google 試算表'), h('p', { class: 'muted' }, '每分鐘同步到你自己的一份試算表。'),
      h('button', { type: 'button', class: 'small solid-go', disabled: busy, onclick: connect }, busy ? '連接中' : '連接')),
    h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => { later = true; store.set('split_later', '1'); solo('solo'); } }, '先存在手機，之後再連'))];
}

// ----- 我的花費 -----
function soloView() {
  const all = entries(), t = spent(), back = shops().filter(s => s.state !== '未達門檻' && s.state !== '已收到').reduce((n, s) => n + s.back, 0);
  const todo = records.filter(r => missingOf(r).length).sort((a, b) => (a.date < b.date ? 1 : -1));
  const status = syncText(), press = !connected() ? () => go('connect') : status === '重新連接' ? connect : null;
  const row = (e, cls, tags) => h(e.r ? 'button' : 'div', { type: e.r ? 'button' : null, class: 'row entry ' + cls, onclick: e.r ? () => openEdit(e.r) : () => {} },
    h('span', { class: 'line' }, h('b', {}, e.item || '還沒填名稱'), h('b', { class: 'amount' }, cash(e.share === null ? e.amount : e.share, e.currency))),
    h('span', { class: 'line' }, h('span', { class: tags ? 'muted amount' : 'muted' }, tags ? day(e.date) : e.split ? '總共 ' + cash(e.amount, e.currency) + (e.payer && e.payer !== '我' ? '，' + e.payer + '先付' : '') : [e.type, e.pay].filter(Boolean).join('，')),
      h('span', { class: 'tags' }, (tags || [e.open && '還沒分攤']).filter(Boolean).map(x => h('span', { class: 'tag' }, x)), !tags && [!e.open && e.split && '分帳', e.r && e.r.refund && '退稅'].filter(Boolean).map(x => h('span', { class: 'tag calm' }, x)))));
  const done = all.filter(e => !todo.includes(e.r)), days = [...new Set(done.map(e => e.date))];
  return [h('header', {}, h('h1', {}, '我的花費'), topLinks(['我的團', 'groups'])),
    h('section', { class: 'card' }, h('div', { class: 'line' }, h('span', { class: 'soft' }, '我花了'), press ? h('button', { type: 'button', class: 'soft under', disabled: busy, onclick: press }, status) : h('span', { class: 'soft' }, status)),
      h('p', { class: 'big' }, fmt(t.sum, foreign()), h('small', {}, unit(foreign()))),
      t.missing > 0 && h('p', { class: 'soft' }, '有 ' + t.missing + ' 筆沒有匯率，還沒算進去'),
      records.some(r => r.refund) && h('button', { type: 'button', class: 'white between', onclick: () => solo('refund') }, h('span', {}, '預計退稅'), h('span', {}, back.toLocaleString('en-US') + ' ' + YEN))),
    h('main', {}, errorBox(), notice && h('p', { class: 'note' }, notice), syncError && connected() && h('p', { class: 'error' }, syncError),
      todo.length > 0 && [h('h2', {}, '待整理'), todo.map(r => row({ ...all.find(e => e.id === r.id), share: null }, 'ask', missingOf(r).filter(x => x !== '名稱待填')))],
      days.map(d => [h('h2', {}, day(d)), done.filter(e => e.date === d).map(e => row(e, ''))]),
      connected() && h('a', { class: 'link center', href: 'https://docs.google.com/spreadsheets/d/' + link.file, target: '_blank', rel: 'noopener' }, '打開試算表')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => { quick = newRecord(); solo('quick'); } }, '記一筆'))];
}

// ----- 記一筆：當下只要填金額 -----
function newRecord() {
  const t = myTrips()[0];
  return { id: newId(), amount: '', currency: foreign(), out: foreign(), item: '', type: '', pay: PAYS[0], date: today(), rate: 0,
    split: false, trip: t ? t.id : '', paid: '全部', mine: '', mineCurrency: '', share: t ? stateOf(t).names.slice() : [], flag: false, opened: null,
    refund: false, store: '', tax: TAXES[0], low: '', fee: '', feeUnit: '%', customs: false };
}
const convertNow = r => (n, c) => byRate(n, c, r.pay);
function quickView() {
  const r = quick;
  const item = h('input', { id: 'item', class: 'text', maxlength: '40', autocomplete: 'off', placeholder: '可以之後再填', value: r.item });
  item.addEventListener('input', () => { r.item = item.value; });
  const mark = (text, key, on) => h('button', { type: 'button', class: 'chip name', style: 'min-height:56px', 'aria-pressed': String(r[key]), onclick: () => { on(!r[key]); draw(true); } }, text);
  return [h('header', {}, h('h1', {}, '記一筆'), topLinks(['我的花費', 'solo'])),
    h('section', { class: 'card' }, amountBox(r, '金額', () => {}, convertNow(r))),
    h('main', {}, errorBox(), h('div', { class: 'field' }, h('label', { for: 'item' }, '買了什麼'), item),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' },
        myTrips().length > 0 && mark('要分帳', 'split', v => { r.split = v; }),
        foreign() === YEN && mark('要退稅', 'refund', v => { r.refund = v; r.type = v && !r.type && data.types.includes('購物') ? '購物' : r.type; }))),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      if (!num(r.amount)) { error = '請先填金額。'; draw(true); return; }
      store1(r); renew(); solo('solo');
    } }, '記下來'))];
}
function store1(r) { r.item = r.item.replace(/\s+/g, ' ').trim(); r.rate = r.rate || data.rates[r.pay] || 0; delete r.kept; put(r); }

// ----- 在團裡記只有自己看得到的 -----
// own 是 true 代表屬於那一團，但是不分帳，也不會送到團裡
function saveOwn(s) {
  error = !num(s.amount) ? '請先填金額。' : !s.date ? '請選哪一天。' : '';
  if (error) { draw(true); document.querySelector('.error').scrollIntoView({ block: 'center' }); return; }
  store1({ ...newRecord(), amount: s.amount, currency: s.currency, item: s.item, type: s.type, pay: s.pay, date: s.date, refund: s.refund, trip: trip.id, share: data.names.slice(), own: true });
  renew();
  spend = newSpend();
  notice = connected() ? '記好了。' : '記好了，只存在這支手機。';
  go('debts');
}
function ownBox() {
  const list = records.filter(r => r.own && !r.split && r.trip === trip.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  return list.length > 0 && [h('h2', {}, '只有我看得到'), list.map(r => h('button', { type: 'button', class: 'row done-order', onclick: () => openEdit(r) }, h('b', {}, r.item || '還沒填名稱'), h('span', { class: 'muted amount' }, money(num(r.amount), r.currency))))];
}

// ----- 修改 -----
let cameFrom = ''; // 從哪一團點進來改的，改完要回去
function openEdit(r) { edit = JSON.parse(JSON.stringify(r)); cameFrom = trip ? trip.id : ''; solo('edit'); }
function leaveEdit() {
  const t = trips().find(x => x.id === cameFrom);
  if (!t) return solo('solo');
  open(t);
  go('debts');
}
const toggle = (text, on, change) => h('label', { class: 'switch' }, h('b', {}, text), h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: e => { change(e.target.checked); draw(true); } }));
const plain = (id, label, value, type, extra) => { const el = h('input', { id, class: 'text', maxlength: '40', autocomplete: 'off', value, ...extra }); el.addEventListener('input', () => type(el.value)); return h('div', { class: 'field' }, h('label', { for: id }, label), el); };
// 會影響大家分攤的內容
const splitPart = r => JSON.stringify([num(r.amount), r.currency, r.item.trim(), r.type, r.pay, r.date, r.split, r.trip, r.paid, r.paid === '一部分' ? [num(r.mine), r.mineCurrency] : 0, r.share, r.flag]);
function editView() {
  const r = edit, old = records.find(x => x.id === r.id), t = tripOf(r), state = stateOf(t), last = h('footer', {});
  const each = h('b', {}), back = h('b', {});
  const refresh = () => {
    each.textContent = r.flag ? '多出待認領' : r.share.length ? cash(num(r.amount) / r.share.length, r.currency) : '—';
    back.textContent = refundOf(r).toLocaleString('en-US') + ' ' + YEN;
    const same = r.opened && old && splitPart(old) === splitPart(r);
    const keepButton = (text, cls) => h('button', { type: 'button', class: cls, disabled: busy, onclick: () => saveEdit(false) }, text);
    last.replaceChildren(...(r.split && !same ? [keepButton('先存著', 'half back'), h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => saveEdit(true) }, busy ? '儲存中' : '開放分攤')] : [keepButton(busy ? '儲存中' : '記下來', 'go half')]));
  };
  const amount = amountBox(r, '金額', refresh, convertNow(r));
  const date = dateField(r); date.addEventListener('change', refresh);
  const pick = (key, value) => { r[key] = value; };
  const fee = h('input', { id: 'fee', 'aria-label': '手續費', class: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: r.fee });
  fee.addEventListener('input', () => { r.fee = fee.value; refresh(); });
  refresh();
  return [h('header', {}, h('h1', {}, '修改'), h('button', { type: 'button', class: 'link', disabled: busy, onclick: leaveEdit }, cameFrom ? '誰欠誰' : '我的花費')),
    h('section', { class: 'card' }, amount),
    h('main', {}, errorBox(),
      plain('item', '買了什麼', r.item, v => { r.item = v; refresh(); }),
      field('類別', chips(data.types, r.type, v => pick('type', v), 4)),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));gap:12px' }, field('怎麼付', chips(PAYS, r.pay, v => { r.pay = v; r.rate = 0; }, 2)), date),
      myTrips().length > 0 && h('section', { class: 'box' }, toggle('分帳', r.split, v => { r.split = v; if (v && !state) pickTrip(r, myTrips()[0].id); }),
        r.split && state && [myTrips().length > 1 ? chips(myTrips().map(x => x.title), t.title, v => pickTrip(r, myTrips().find(x => x.title === v).id), 1, true) : h('p', { class: 'muted' }, t.title),
          chips(['我全付', '付一部分', '還沒付'], { 全部: '我全付', 一部分: '付一部分' }[r.paid] || r.paid, v => pick('paid', { 我全付: '全部', 付一部分: '一部分' }[v] || v), 3, true),
          r.paid === '一部分' && smallAmount('我付了多少', r.mine, r.mineCurrency || r.currency, v => { r.mine = v; refresh(); }, c => { r.mineCurrency = c; }),
          chips(state.names, r.share, v => { r.share = r.share.includes(v) ? r.share.filter(n => n !== v) : state.names.filter(n => n === v || r.share.includes(n)); }, row(state.names), true),
          check('有人要多出', r.flag, v => pick('flag', v)),
          h('div', { class: 'line' }, h('span', {}, '每人'), each)]),
      (r.out || foreign()) === YEN && h('section', { class: 'box' }, toggle('退稅', r.refund, v => pick('refund', v)),
        r.refund && [plain('store', '店名', r.store, v => { r.store = v; }, { list: 'stores', onchange: () => { const x = records.find(y => y.id !== r.id && y.store === r.store.trim() && y.fee); if (x && !r.fee) { r.fee = x.fee; r.feeUnit = x.feeUnit; draw(true); } } }),
          h('datalist', { id: 'stores' }, [...new Set(records.map(x => x.store).filter(Boolean))].map(value => h('option', { value }))),
          chips(TAXES, r.tax, v => pick('tax', v), 3),
          r.tax === '兩種都有' && plain('low', '8% 的金額（含稅）', r.low, v => { r.low = v; refresh(); }, { inputmode: 'decimal' }),
          h('div', { class: 'small-amount fee' }, h('label', { for: 'fee' }, '手續費'), fee, h('div', { class: 'coin light', role: 'group', 'aria-label': '手續費的單位' },
            ['%', YEN].map(u => h('button', { type: 'button', 'aria-pressed': String(r.feeUnit === u), onclick: () => { r.feeUnit = u; draw(true); } }, u)))),
          h('div', { class: 'line' }, h('span', {}, '預計退'), back)]),
      h('button', { type: 'button', class: 'link danger', disabled: busy, onclick: () => { if (!sure) { sure = true; draw(true); return; } removeRecord(r.id); } }, sure ? '確定刪掉' : '刪掉這筆')),
    last];
}
function pickTrip(r, id) { r.trip = id; const s = stateOf(tripOf(r)); r.share = s.names.slice(); }
// 從團裡拿回來，拿回來之後就不會分攤了
async function takeBack(r) {
  const x = r.opened, t = trips().find(v => v.id === x.trip), state = stateOf(t);
  if (!t) throw new Error('這支手機找不到那一團，請先加入。');
  const o = state && (state.orders || []).find(v => isMine(v, x));
  if (o) await callTrip(t, 'webRemoveOrder', newId(), { row: o.row, item: o.item, date: o.date, amount: o.amount }, t.me);
  else await callTrip(t, 'webUndoExpense', newId(), x.sent);
  r.opened = null;
  const saved = records.find(v => v.id === r.id);
  if (saved) put({ ...saved, opened: null });
}
// 放進團裡。amount 是大家要分的金額，已經收到退稅就先扣掉
async function putIn(r) {
  const t = tripOf(r), whole = num(r.amount), back = r.got ? (r.currency === YEN ? r.got : r.got * rateOf(r)) : 0, open = r.paid !== '全部';
  const amount = open ? whole : whole - back;
  const sent = { amount, currency: r.currency, item: r.item, type: r.type, pay: r.pay, date: r.date, payer: open ? '' : t.me, share: r.share, open,
    paid: r.paid === '一部分' ? { amount: num(r.mine), currency: r.mineCurrency || r.currency } : null, by: t.me, flag: r.flag, extra: {} };
  r.sendId = r.sendId || newId(); // 斷線重按也只會記一次
  put(r);
  const done = await callTrip(t, 'webSaveExpense', r.sendId, sent);
  if (!done.open && open) sent.payer = t.me; // 填一部分，但其實付滿了
  r.opened = { trip: t.id, item: r.item, date: r.date, amount, payer: sent.payer, open: done.open, sent };
  delete r.sendId;
  put(r);
}
function saveEdit(opening) {
  const r = edit, old = records.find(x => x.id === r.id);
  const need = opening && [!r.item.trim() && '請填買了什麼。', !r.type && '請選類別。', r.paid === '一部分' && !num(r.mine) && '請填你付了多少。', r.paid === '一部分' && partOf(r) > num(r.amount) * 1.001 && '你付的錢超過總金額了。', !r.share.length && '請選誰要一起分。'].find(Boolean);
  error = !num(r.amount) ? '請先填金額。' : !r.date ? '請選哪一天。' : need || '';
  if (error) { draw(true); document.querySelector('.error').scrollIntoView({ block: 'center' }); return; }
  renew();
  if (!r.refund) { r.customs = false; delete r.got; }
  send(async () => {
    if (old.opened && splitPart(old) !== splitPart(r)) { delete r.sendId; await takeBack(r); }
    store1(r);
    if (opening) await putIn(r);
    leaveEdit();
    notice = opening ? '已經開放分攤。' : '';
  });
}
function removeRecord(id) {
  send(async () => {
    const r = records.find(x => x.id === id);
    if (r.opened) await takeBack(r);
    records = records.filter(x => x.id !== id); saveRecords();
    link.removed = (link.removed || []).concat(id); saveLink();
    leaveEdit();
  });
}

// ----- 退稅 -----
function refundView() {
  const list = shops(), waiting = list.filter(s => s.state === '等海關確認'), open = list.filter(s => !['未達門檻', '已收到'].includes(s.state));
  const n = x => x.toLocaleString('en-US') + ' ' + YEN;
  const change = (s, work) => { s.list.forEach(r => { work(r); put(r); }); draw(true); };
  const card = s => h('section', { class: 'box' }, h('div', { class: 'line' }, h('b', {}, s.store), h('span', { class: 'tag' + (s.state === '已收到' || s.state === '海關已確認' ? ' calm' : '') }, s.state)),
    h('div', { class: 'line' }, h('span', { class: 'muted' }, s.date.slice(5).split('-').map(Number).join('/') + '，買了 ' + n(s.paid)), h('b', { class: 'amount' }, s.left > 0 ? '未稅還差 ' + n(Math.ceil(s.left)) : (s.state === '已收到' ? '收到 ' : '退 ') + n(s.back))),
    s.state === '海關已確認' && (got && got.key === s.key ? [h('div', { class: 'small-amount' }, gotInput(), YEN), h('button', { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => receive(s) }, busy ? '儲存中' : '記下來')]
      : h('div', { class: 'pair' }, h('button', { type: 'button', class: 'small', onclick: () => { got = { key: s.key, amount: s.back.toLocaleString('en-US') }; draw(true); } }, '收到退稅'), h('button', { type: 'button', class: 'link', onclick: () => change(s, r => { r.customs = false; }) }, '還沒確認'))),
    s.state === '已收到' && h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => send(async () => { s.list.forEach(r => { delete r.got; put(r); }); await regroup(s.list); }) }, '還沒收到'));
  return [h('header', {}, h('h1', {}, '退稅'), topLinks(['我的花費', 'solo'])),
    h('section', { class: 'card' }, h('p', { class: 'soft' }, '預計退稅'), h('p', { class: 'big' }, open.reduce((t, s) => t + s.back, 0).toLocaleString('en-US'), h('small', {}, ' ' + YEN)),
      waiting.length > 0 && h('button', { type: 'button', class: 'white', onclick: () => { waiting.forEach(s => s.list.forEach(r => { r.customs = true; put(r); })); draw(true); } }, '海關確認了')),
    h('main', {}, errorBox(), list.map(card))];
}
function gotInput() {
  const el = h('input', { class: 'text', 'aria-label': '收到多少', inputmode: 'decimal', autocomplete: 'off', value: got.amount });
  el.addEventListener('input', () => { got.amount = el.value; });
  return el;
}
function receive(s) { // 照每一筆預計的金額分配實際收到的錢
  const all = num(got.amount), sum = s.list.reduce((t, r) => t + refundOf(r), 0);
  let left = all;
  s.list.forEach((r, i) => { r.got = i === s.list.length - 1 ? left : Math.round(sum ? all * refundOf(r) / sum : 0); left -= r.got; put(r); });
  got = null;
  send(() => regroup(s.list));
}
// 一起分的東西，退回來的錢也要大家分：把團裡的金額改成扣掉退稅的
async function regroup(list) {
  for (const x of list) {
    const r = records.find(v => v.id === x.id);
    if (!r.opened || r.opened.payer !== (tripOf(r) || {}).me || r.flag) continue;
    await takeBack(r);
    await putIn(r);
  }
}
