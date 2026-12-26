const TYPES = ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'];
const METHODS = ['現金', '銀行轉帳', 'LINE Pay', '街口支付', '其他'];
const NOBODY = '當場結清';
const API = 'https://script.google.com/macros/s/AKfycbwZdhQUzxARyzO10XYDS4itneUJkSgM7J2eXzqggeuD8g-JrNfkdvm5ZKUNG__FSNPuJQ/exec';

let key = '';
let data = null;
let me = '';
let view = 'spend';
let busy = false;
let error = '';
let spend, repay, saved, notice = '', phone = 'unknown';

// ----- 小工具 -----
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  });
  kids.flat(3).forEach(k => { if (k || k === 0) el.append(k); });
  return el;
}
const short = n => (n.length === 3 ? n.slice(1) : n);
const num = t => Number(String(t).replace(/[^\d.]/g, '')) || 0;
const fmt = n => Math.round(n).toLocaleString('en-US');
const unit = c => (c === '日圓' ? ' 日圓' : ' 元');
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const store = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 無痕模式可能不給存，網址裡也有記 */ } }
};
function typed(value) { // 邊打邊加逗號
  const [a, ...b] = value.replace(/[^\d.]/g, '').split('.');
  return (a ? Number(a).toLocaleString('en-US') : b.length ? '0' : '') + (b.length ? '.' + b.join('').slice(0, 2) : '');
}
async function call(name, ...args) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  let result;
  try {
    // 內容型態用純文字，瀏覽器才不會先送一次 Apps Script 不會回答的詢問
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key, name, args }), signal: stop.signal });
    result = await res.json();
  } catch (e) {
    throw new Error(name === 'webLoad' ? '現在連不上，請看一下網路。' : '沒有存到，網路可能不穩。你填的內容還在，請再按一次，不會重複記。');
  } finally {
    clearTimeout(timer);
  }
  if (result.error) throw new Error(/[\u4e00-\u9fff]/.test(result.error) ? result.error : '試算表那邊出錯了，請再按一次，不會重複記。');
  if (name === 'webLoad') keep(result.value);
  else if (result.value.state) keep(result.value.state);
  return result.value;
}
function keep(state) { data = state; store.set('split_state', JSON.stringify(state)); }
async function send(work) {
  if (busy) return;
  busy = true; error = ''; draw(true);
  try { await work(); } catch (e) { error = e.message; }
  busy = false; draw(true);
  if (error) { const el = document.querySelector('.error'); if (el) el.scrollIntoView({ block: 'center' }); }
}
function go(name) { view = name; error = ''; draw(); }

// ----- 資料 -----
const debt = (a, b) => data.debts.find(d => d.from === a && d.to === b);
function owed(a, b, currency) { // a 還欠 b 多少，b 欠 a 就是負數
  const k = currency === '日圓' ? 'jpy' : 'twd';
  return (debt(a, b) || { [k]: 0 })[k] - (debt(b, a) || { [k]: 0 })[k];
}
function newSpend() {
  return { id: newId(), amount: '', currency: '日圓', item: '', type: '餐飲', pay: '現金', date: today(), payer: me, share: data.names.slice() };
}
function newRepay(from, to) {
  const first = data.debts.find(d => d.from === me) || data.debts[0];
  const a = from || (first && first.from) || me;
  return { id: newId(), amount: '', currency: '日圓', from: a, to: to || (first && first.to) || data.names.find(n => n !== a), method: '現金', other: '', date: today() };
}
function choose(name) {
  me = name;
  store.set('split_me', name);
  history.replaceState(null, '', '?k=' + encodeURIComponent(key) + '&me=' + data.names.indexOf(name));
  rememberUrl();
  spend = spend || newSpend();
  spend.payer = name;
}

// ----- 共用畫面 -----
const errorBox = () => error && h('p', { class: 'error', role: 'alert' }, error);
const meLink = () => h('button', { type: 'button', class: 'link', onclick: () => { notice = ''; go('mine'); } }, '我是' + short(me));
function chips(list, value, pick, columns, name) {
  return h('div', { class: 'grid', style: 'grid-template-columns:repeat(' + columns + ',minmax(0,1fr))' },
    list.map(v => h('button', { type: 'button', class: 'chip' + (name ? ' name' : ''), 'aria-pressed': String(Array.isArray(value) ? value.includes(v) : v === value), onclick: () => { pick(v); draw(true); } }, name ? short(v) : v)));
}
// 換幣別時，填好的數字也照匯率換算；換回來會是原本填的數字
function switchCurrency(form, currency, convert) {
  if (form.currency === currency) return;
  const kept = form.kept;
  if (num(form.amount)) {
    const next = kept && kept.shown === form.amount && kept.back === currency ? kept.amount : convert(num(form.amount), currency);
    form.kept = { shown: next, back: form.currency, amount: form.amount };
    form.amount = next;
  }
  form.currency = currency;
}
const byRate = (n, currency, rate) => (rate ? fmt(currency === '台幣' ? n * rate : n / rate) : fmt(n));
function amountBox(form, label, refresh, convert) {
  const input = h('input', { 'aria-label': label, inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: form.amount });
  input.addEventListener('input', () => {
    const end = input.selectionStart === input.value.length;
    if (end) input.value = typed(input.value);
    form.amount = input.value;
    refresh();
  });
  input.addEventListener('blur', () => { input.value = form.amount = typed(input.value); });
  return h('div', { class: 'sum' }, input, h('div', { class: 'coin' },
    ['日圓', '台幣'].map(c => h('button', { type: 'button', 'aria-pressed': String(form.currency === c), onclick: () => { switchCurrency(form, c, convert); draw(true); } }, c))));
}
function dateField(form) {
  const input = h('input', { id: 'date', class: 'text', type: 'date', value: form.date });
  input.addEventListener('change', () => { form.date = input.value; });
  return h('div', { class: 'field' }, h('label', { for: 'date' }, '哪一天'), input);
}
const field = (label, ...kids) => h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', {}, label), kids);

// ----- 第一次打開：你是誰 -----
function whoView() {
  return [h('header', {}, h('h1', {}, '你是誰？')),
    h('main', {}, h('p', { class: 'muted' }, '選一次就好，之後打開會記得。'),
      data.names.map(n => h('button', { type: 'button', class: 'chip name', style: 'min-height:56px', onclick: () => { choose(n); notice = ''; go(phone === 'on' || phone === 'none' ? 'spend' : 'mine'); if (phone === 'on') savePhone().catch(() => {}); } }, n)))];
}

// ----- 我：換人、收錢通知 -----
function mineView() {
  const title = h('div', {}, h('h2', {}, '有人給你錢時，手機會通知你'), h('p', { class: 'muted' }, '會寫誰給的、多少錢、怎麼給的。只送到這支手機，不用留信箱或電話。'));
  const wide = (text, cls, onclick) => h('button', { type: 'button', class: 'small wide ' + cls, disabled: busy, onclick }, text);
  const parts = {
    ask: () => [title, wide(busy ? '設定中' : '允許通知', 'solid', () => send(async () => { await turnOnPhone(); notice = '這支手機會收到通知了。可以按下面的按鈕試一次。'; }))],
    on: () => [title, h('p', { class: 'note' }, notice || '這支手機已經會收到通知。'),
      wide(busy ? '傳送中' : '傳一則通知試試看', '', () => send(async () => { await call('webTestPush', me); notice = '送出去了，等幾秒看手機有沒有跳出來。'; })),
      h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => send(async () => { await turnOffPhone(); notice = ''; }) }, '不要再通知這支手機')],
    install: () => [title, h('p', {}, 'iPhone 要先把網站加到主畫面，才能收到通知：'),
      h('ol', { class: 'steps' }, h('li', {}, '用 Safari 打開這個網頁，按「分享」。'), h('li', {}, '選「加入主畫面」。'), h('li', {}, '從主畫面的「旅行分帳」打開，再按右上角的「我是' + short(me) + '」。'))],
    blocked: () => [title, h('p', { class: 'note' }, '這支手機不允許這個網站通知。請到手機或瀏覽器的設定，把「旅行分帳」的通知打開，再重新打開網站。')],
    none: () => [h('p', { class: 'note' }, '這個瀏覽器不能收通知。記帳還是可以正常用。')],
    unknown: () => []
  };
  return [h('header', {}, h('h1', {}, '我是' + short(me)), h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => go('who') }, '換人')),
    h('main', {}, errorBox(), parts[phone]()),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => go('spend') }, '記一筆消費'))];
}

// ----- 記一筆消費 -----
function spendView() {
  const s = spend;
  const about = h('p', { class: 'soft' });
  const total = h('div', { class: 'total', 'aria-live': 'polite' });
  const refresh = () => {
    const n = num(s.amount);
    const card = s.currency === '日圓' && s.pay === '刷卡';
    const rate = card ? data.card : data.cash;
    about.textContent = rate ? '大約 ' + (s.currency === '日圓' ? fmt(n * rate) + ' 元' : fmt(n / rate) + ' 日圓') + '，台銀' + (card ? '即期' : '現金') + '賣出 ' + rate : '現在讀不到匯率';
    total.replaceChildren(s.share.length ? s.share.length + ' 個人分，每人' : '還沒選誰要分', h('b', {}, s.share.length ? fmt(n / s.share.length) + unit(s.currency) : '—'));
  };
  const item = h('input', { id: 'item', class: 'text', maxlength: '40', autocomplete: 'off', placeholder: '例如：拉麵晚餐', value: s.item });
  item.addEventListener('input', () => { s.item = item.value; });
  const settled = h('input', { type: 'checkbox', checked: s.payer === NOBODY, onchange: e => { s.payer = e.target.checked ? NOBODY : me; draw(true); } });
  const sum = amountBox(s, '金額', refresh, (n, c) => byRate(n, c, s.pay === '刷卡' ? data.card : data.cash));
  refresh();
  return [h('header', {}, h('h1', {}, '記一筆消費'), h('div', { class: 'links' }, h('button', { type: 'button', class: 'link', onclick: () => openDebts() }, '看誰欠誰'), meLink())),
    h('section', { class: 'card' }, sum, about),
    h('main', {}, errorBox(),
      h('div', { class: 'field' }, h('label', { for: 'item' }, '買了什麼'), item),
      field('類別', chips(TYPES, s.type, v => { s.type = v; }, 4)),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));gap:12px' },
        field('怎麼付', chips(['現金', '刷卡'], s.pay, v => { s.pay = v; s.kept = null; }, 2)), dateField(s)),
      field('誰先付', chips(data.names, s.payer, v => { s.payer = v; }, 5, true), h('label', { class: 'check' }, settled, '當場就各付各的，沒有人欠錢')),
      field('誰要一起分', chips(data.names, s.share, v => { s.share = s.share.includes(v) ? s.share.filter(n => n !== v) : data.names.filter(n => n === v || s.share.includes(n)); }, 5, true))),
    h('footer', {}, total, h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveSpend }, busy ? '儲存中' : '記下來'))];
}
function saveSpend() {
  const s = spend;
  error = !num(s.amount) ? '請先填金額。' : !s.item.trim() ? '請填買了什麼。' : !s.date ? '請選哪一天。' : !s.share.length ? '請選誰要一起分。' : '';
  if (error) { draw(true); document.querySelector('.error').scrollIntoView({ block: 'center' }); return; }
  send(async () => {
    const sent = { amount: num(s.amount), currency: s.currency, item: s.item, type: s.type, pay: s.pay, date: s.date, payer: s.payer, share: s.share };
    const r = await call('webSaveExpense', s.id, sent);
    saved = { form: s, sent, each: r.each, open: '', draft: '', given: {}, ids: {}, undo: newId() };
    spend = newSpend();
    view = 'saved';
  });
}

// ----- 記好之後 -----
function savedView() {
  const v = saved, s = v.sent, u = unit(s.currency);
  const others = s.payer === NOBODY ? [] : s.share.filter(n => n !== s.payer);
  const anyGiven = Object.keys(v.given).length > 0;
  const undo = () => send(async () => {
    await call('webUndoExpense', v.undo, s);
    spend = v.form;
    spend.id = newId();
    view = 'spend';
  });
  const person = n => {
    const paid = v.given[n], left = v.each - (paid ? paid.amount : 0);
    const status = !paid ? '要給 ' + fmt(v.each) + u : left > 0.5 ? '給了 ' + fmt(paid.amount) + '，還欠 ' + fmt(left) + u : left < -0.5 ? '給了 ' + fmt(paid.amount) + u + '，多給 ' + fmt(-left) : '給完了';
    const line = h('div', { class: 'line' }, h('div', {}, h('b', {}, short(n)), h('div', { class: 'muted' }, status)),
      paid ? h('button', { type: 'button', class: 'small', disabled: busy, onclick: () => send(async () => {
        await call('webUndoRepayment', paid.undo, paid);
        delete v.given[n]; delete v.ids[n];
      }) }, '記錯了') : v.open !== n && h('button', { type: 'button', class: 'small', disabled: busy, onclick: () => { v.open = n; v.draft = fmt(v.each); draw(true); } }, '給現金'));
    if (v.open !== n || paid) return h('section', { class: 'row' }, line);
    const input = h('input', { 'aria-label': short(n) + '給了多少', class: 'text', inputmode: 'decimal', style: 'flex:1 1 0;min-width:0', value: v.draft });
    input.addEventListener('input', () => { v.draft = input.value; });
    return h('section', { class: 'row' }, line, h('div', { class: 'line' }, input, u.trim(),
      h('button', { type: 'button', class: 'small solid', disabled: busy, onclick: () => {
        if (!num(v.draft)) { error = '請填給了多少。'; draw(true); return; }
        send(async () => {
          v.ids[n] = v.ids[n] || newId();
          const give = { from: n, to: s.payer, amount: num(v.draft), currency: s.currency, method: '現金', date: s.date, by: me };
          const r = await call('webSaveRepayment', v.ids[n], give);
          v.given[n] = { ...give, amount: r.amount, undo: newId() };
          v.open = '';
        });
      } }, busy ? '儲存中' : '給了')));
  };
  return [h('div', { class: 'done' }, h('h1', {}, '記好了'),
      h('p', {}, s.item + '，' + fmt(s.amount) + u + '，' + (s.payer === NOBODY ? '當場各付各的' : short(s.payer) + '先付')),
      !anyGiven && h('button', { type: 'button', class: 'link', disabled: busy, onclick: undo }, '寫錯了，拿回來改')),
    h('main', {}, errorBox(), others.length > 0 && [
      h('div', {}, h('h2', {}, '有人現在就給' + short(s.payer) + '現金嗎？'), h('p', { class: 'muted' }, '沒有給完的會留在總欠款裡，回國再一起算。')),
      others.map(person)]),
    h('footer', {}, h('button', { type: 'button', class: 'half back', disabled: busy, onclick: () => openDebts() }, '看誰欠誰'),
      h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => go('spend') }, '再記一筆'))];
}

// ----- 誰欠誰 -----
function openDebts() {
  notice = '';
  go('debts');
  call('webLoad').then(() => { if (view === 'debts') draw(true); }).catch(() => { if (view === 'debts') { error = '現在連不上，這是剛才的數字。'; draw(true); } });
}
function debtsView() {
  const mine = data.debts.filter(d => d.from === me), tome = data.debts.filter(d => d.to === me);
  const rest = data.debts.filter(d => d.from !== me);
  const sum = tome.reduce((a, d) => ({ jpy: a.jpy + d.jpy, twd: a.twd + d.twd }), { jpy: 0, twd: 0 });
  const pay = d => { repay = newRepay(d.from, d.to); go('repay'); };
  const amount = (label, d) => h('div', {}, h('p', {}, label), h('p', { class: 'big' }, fmt(d.jpy), h('small', {}, ' 日圓')), h('p', { class: 'soft' }, '台幣的話是 ' + fmt(d.twd) + ' 元'));
  return [h('header', {}, h('h1', {}, '誰欠誰'), meLink()),
    mine.map(d => h('section', { class: 'card', style: 'margin-bottom:12px;gap:12px' }, amount('你還要給' + short(d.to), d),
      h('button', { type: 'button', class: 'white', onclick: () => pay(d) }, '我給' + short(d.to) + '錢了'))),
    !mine.length && h('section', { class: 'card' }, tome.length ? amount('大家總共還要給你', sum) : h('p', { style: 'font-size:20px;font-weight:700' }, data.debts.length ? '你現在沒有欠錢' : '現在大家都互不相欠')),
    h('main', {}, notice && h('p', { class: 'note' }, notice), errorBox(),
      rest.length > 0 && h('h2', {}, tome.length ? '誰還沒給' : '其他人'),
      rest.map(d => h('section', { class: 'row' }, h('div', { class: 'line' },
        h('div', {}, h('b', {}, short(d.from) + '要給' + (d.to === me ? '你' : short(d.to))), h('div', { class: 'muted' }, fmt(d.jpy) + ' 日圓，或 ' + fmt(d.twd) + ' 元')),
        h('button', { type: 'button', class: 'small', 'aria-label': short(d.from) + '給' + short(d.to) + '錢了', onclick: () => pay(d) }, '給錢了'))))),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => go('spend') }, '記一筆消費'))];
}

// ----- 記一筆還錢 -----
function repayView() {
  const r = repay;
  const due = owed(r.from, r.to, r.currency), total = h('div', { class: 'total', 'aria-live': 'polite' });
  const refresh = () => {
    const rest = due - num(r.amount), a = short(r.from), b = short(r.to);
    total.replaceChildren(rest > 0.5 ? '記完，' + a + '還欠' + b : rest < -0.5 ? '記完，變成' + b + '欠' + a : '記完，' + a + '和' + b,
      h('b', {}, Math.abs(rest) <= 0.5 ? '互不相欠' : fmt(Math.abs(rest)) + unit(r.currency)));
  };
  const sum = amountBox(r, '給了多少錢', refresh, (n, c) => (due > 0.5 && Math.abs(due - n) <= 0.5 ? fmt(owed(r.from, r.to, c)) : byRate(n, c, data.cash)));
  const other = h('input', { class: 'text', 'aria-label': '用什麼方式給', maxlength: '20', placeholder: '寫下用什麼方式給', value: r.other });
  other.addEventListener('input', () => { r.other = other.value; });
  const pick = (k, o) => v => { r.kept = null; if (v === r[o]) r[o] = r[k]; r[k] = v; };
  refresh();
  return [h('header', {}, h('h1', {}, '記一筆還錢'), h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => go('debts') }, '不記了')),
    h('section', { class: 'card' }, sum, due > 0.5 && h('button', { type: 'button', class: 'outline', onclick: () => { r.amount = fmt(due); draw(true); } }, '全部還清，' + fmt(due) + unit(r.currency))),
    h('main', {}, errorBox(),
      field('誰給的', chips(data.names, r.from, pick('from', 'to'), 5, true)),
      field('給了誰', chips(data.names, r.to, pick('to', 'from'), 5, true)),
      field('怎麼給', chips(METHODS, r.method, v => { r.method = v; }, 3), r.method === '其他' && other),
      dateField(r)),
    h('footer', {}, total, h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveRepay }, busy ? '儲存中' : '記下來'))];
}
function saveRepay() {
  const r = repay, method = r.method === '其他' ? r.other.trim() : r.method;
  error = !num(r.amount) ? '請先填金額。' : !method ? '請寫下用什麼方式給。' : !r.date ? '請選哪一天。' : '';
  if (error) { draw(true); return; }
  send(async () => {
    const res = await call('webSaveRepayment', r.id, { from: r.from, to: r.to, amount: num(r.amount), currency: r.currency, method, date: r.date, by: me });
    const b = r.to === me ? '你' : short(r.to);
    notice = '記好了，' + short(r.from) + '給了' + b + ' ' + fmt(res.amount) + unit(r.currency) + '。' +
      ({ sent: '已經通知' + b + '。', none: b + '還沒有打開通知，請自己跟' + b + '說一聲。', failed: '通知沒有送出去，請自己跟' + b + '說一聲。' }[res.notice] || '');
    view = 'debts';
  });
}

// ----- 開始 -----
const VIEWS = { key: keyView, wait: waitView, who: whoView, mine: mineView, spend: spendView, saved: savedView, debts: debtsView, repay: repayView };
function draw(stay) {
  document.getElementById('app').replaceChildren(...VIEWS[view]().flat(3).filter(Boolean));
  if (!stay) window.scrollTo(0, 0);
}

// 主畫面的圖示如果沒有帶到通行碼，就請他把網址貼上來
function keyView() {
  const input = h('input', { id: 'url', class: 'text', autocomplete: 'off', placeholder: 'https://' });
  return [h('header', {}, h('h1', {}, '旅行分帳')),
    h('main', {}, h('p', {}, '請貼上群組裡傳給你的完整網址。貼一次就好，之後會記得。'),
      h('div', { class: 'field' }, h('label', { for: 'url' }, '網址'), input), errorBox()),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      const found = /[?&]k=([\w-]+)/.exec(input.value);
      if (!found) { error = '這個網址不完整，請整串複製再貼一次。'; draw(true); return; }
      key = found[1];
      store.set('split_key', key);
      open();
    } }, '打開'))];
}
function waitView() {
  return [h('header', {}, h('h1', {}, '旅行分帳')), h('main', {}, error ? errorBox() : h('p', { class: 'muted' }, '讀取中'),
    error && h('button', { type: 'button', class: 'small wide', onclick: open }, '再試一次'), error && h('button', { type: 'button', class: 'link', onclick: () => go('key') }, '貼上別的網址'))];
}
function enter() {
  const at = new URLSearchParams(location.search).get('me');
  const known = data.names[/^\d$/.test(at || '') ? Number(at) : -1] || store.get('split_me');
  if (data.names.includes(known)) { choose(known); go(location.hash === '#debts' ? 'debts' : 'spend'); } else go('who');
}
async function open() {
  // 先用上次的資料打開畫面，再在背後換成最新的
  let fresh = true;
  try { data = JSON.parse(store.get('split_state')); fresh = !data; } catch (e) { data = null; }
  if (data) enter(); else go('wait');
  try {
    await call('webLoad');
    if (fresh || !data.names.includes(me)) enter();
    else if (view === 'debts' || view === 'who') draw(true);
  } catch (e) {
    if (fresh || /網址/.test(e.message)) { error = e.message; view = 'wait'; draw(); }
  }
  if (!data) return;
  phone = await checkPhone();
  if (view === 'mine') draw(true);
}
(function start() {
  key = new URLSearchParams(location.search).get('k') || store.get('split_key');
  if (!key) { go('key'); return; }
  store.set('split_key', key);
  open();
})();
