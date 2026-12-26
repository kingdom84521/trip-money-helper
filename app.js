// 這個網站不綁定哪一趟旅行。人名、幣別、類別、匯率都由那趟旅行的試算表告訴它（見 README 的「資料格式」）
const PAYS = ['現金', '刷卡'];
const OTHER = '其他';

let trip = null; // { id, key, me, title }，id 是那趟旅行的 Apps Script 部署作業 ID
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
const short = n => (/^\p{Script=Han}{3}$/u.test(n) ? n.slice(1) : n); // 三個字的中文名字只叫後面兩個字
const num = t => Number(String(t).replace(/[^\d.]/g, '')) || 0;
const digits = c => data.currencies.find(x => x.name === c).digits || 0; // 這個幣別要顯示到小數第幾位
const fmt = (n, c) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits(c) });
const unit = c => ' ' + data.currencies.find(x => x.name === c).unit;
const money = (n, c) => fmt(n, c) + unit(c);
const tiny = c => 0.5 / 10 ** digits(c); // 比這個還小就當作沒有差
const row = list => Math.min(5, Math.max(list.length, 2)); // 名字一排放幾個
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
const trips = () => { try { return JSON.parse(store.get('split_trips')) || []; } catch (e) { return []; } };
function saveTrip() { store.set('split_trips', JSON.stringify([trip].concat(trips().filter(t => t.id !== trip.id)))); }
async function call(name, ...args) {
  const at = trip;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  let result;
  try {
    // 內容型態用純文字，瀏覽器才不會先送一次 Apps Script 不會回答的詢問
    const res = await fetch('https://script.google.com/macros/s/' + at.id + '/exec', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: at.key, name, args }), signal: stop.signal });
    result = await res.json();
  } catch (e) {
    throw new Error(name === 'webLoad' ? '現在連不上，請看一下網路。' : '沒有存到，網路可能不穩。你填的內容還在，請再按一次，不會重複記。');
  } finally {
    clearTimeout(timer);
  }
  if (result.error) throw new Error(/[\u4e00-\u9fff]/.test(result.error) ? result.error : '試算表那邊出錯了，請再按一次，不會重複記。');
  const state = name === 'webLoad' ? result.value : result.value.state;
  if (state && at === trip) keep(state);
  return result.value;
}
function keep(state) {
  data = state;
  trip.title = state.title;
  saveTrip();
  store.set('split_state_' + trip.id, JSON.stringify(state));
  document.title = state.title;
}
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
  const of = d => (d ? d.amounts[currency] || 0 : 0);
  return of(debt(a, b)) - of(debt(b, a));
}
function newSpend() {
  return { id: newId(), amount: '', currency: data.currencies[0].name, item: '', type: data.types[0], pay: PAYS[0], date: today(), payer: me, share: data.names.slice(), more: false, extra: {}, planned: false, plan: null };
}
function newRepay(from, to) {
  const first = data.debts.find(d => d.from === me) || data.debts[0];
  const a = from || (first && first.from) || me;
  return { id: newId(), amount: '', currency: data.currencies[0].name, from: a, to: to || (first && first.to) || data.names.find(n => n !== a), method: data.methods[0], other: '', date: today() };
}
function choose(name) {
  me = name;
  trip.me = name;
  saveTrip();
  history.replaceState(null, '', '?s=' + trip.id + '&k=' + encodeURIComponent(trip.key) + '&me=' + data.names.indexOf(name));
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
// 說好要多出的人先出多出的部分，剩下的再由大家平分。each 是沒有多出的人要分擔多少
function split(s) {
  const extra = Object.fromEntries(s.more ? s.share.filter(n => s.extra[n] && num(s.extra[n].amount)).map(n => [n, { amount: num(s.extra[n].amount), currency: s.extra[n].currency }]) : []);
  const more = Object.fromEntries(Object.entries(extra).map(([n, e]) => [n, inCurrency(e, s.currency, data.rates[ratePay(s)])]));
  return { extra, more, each: eachOf(num(s.amount), more, s.share) };
}
const eachOf = (amount, more, share) => (amount - Object.values(more).reduce((a, b) => a + b, 0)) / share.length;
const inCurrency = (e, currency, rate) => (e.currency === currency ? e.amount : e.currency === data.currencies[0].name ? e.amount * rate : e.amount / rate);
const ratePay = s => (s.currency === data.currencies[0].name ? s.pay : PAYS[0]); // 用哪一種匯率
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
// 匯率是 1 塊外幣（第一個幣別）換多少本國幣（第二個幣別）
const convertTo = (n, currency, pay) => { const rate = data.rates[pay]; return rate ? (currency === data.currencies[0].name ? n / rate : n * rate) : 0; };
const byRate = (n, currency, pay) => fmt(convertTo(n, currency, pay) || n, currency);
function amountBox(form, label, refresh, convert) {
  const input = h('input', { 'aria-label': label, inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: form.amount });
  input.addEventListener('input', () => {
    const end = input.selectionStart === input.value.length;
    if (end) input.value = typed(input.value);
    form.amount = input.value;
    refresh();
  });
  input.addEventListener('blur', () => { input.value = form.amount = typed(input.value); });
  return h('div', { class: 'sum' }, input, data.currencies.length > 1 && h('div', { class: 'coin' },
    data.currencies.map(x => x.name).map(c => h('button', { type: 'button', 'aria-pressed': String(form.currency === c), onclick: () => { switchCurrency(form, c, convert); draw(true); } }, c))));
}
function dateField(form, label) {
  const input = h('input', { id: 'date', class: 'text', type: 'date', value: form.date });
  input.addEventListener('change', () => { form.date = input.value; });
  return h('div', { class: 'field' }, h('label', { for: 'date' }, label || '哪一天'), input);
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
    h('main', {}, errorBox(), parts[phone](),
      h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => go('trips') }, '現在是「' + data.title + '」，開別的旅行')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => go('spend') }, '記一筆消費'))];
}

// ----- 記一筆消費 -----
function spendView() {
  const s = spend;
  const about = h('p', { class: 'soft' });
  const total = h('div', { class: 'total', 'aria-live': 'polite' });
  const refresh = () => {
    const n = num(s.amount);
    const [foreign, home] = data.currencies.map(x => x.name);
    const pay = ratePay(s);
    const to = s.currency === foreign ? home : foreign;
    about.textContent = !home ? '' : data.rates[pay] ? '大約 ' + money(convertTo(n, to, pay), to) + '，' + data.rateNames[pay] + ' ' + data.rates[pay] : '現在讀不到匯率';
    const { more, each } = split(s), over = each < 0, some = Object.keys(more);
    total.replaceChildren(!s.share.length ? '還沒選誰要分' : over ? '多出的錢超過總金額了' : some.length ? some.map(n => short(n) + '出 ' + money(each + more[n], s.currency)).join('、') + (some.length < s.share.length ? '，其他人各' : '') : s.share.length + ' 個人分，每人',
      (!some.length || some.length < s.share.length) && h('b', {}, s.share.length && !over ? money(each, s.currency) : '—'));
  };
  const item = h('input', { id: 'item', class: 'text', maxlength: '40', autocomplete: 'off', placeholder: '例如：拉麵晚餐', value: s.item });
  item.addEventListener('input', () => { s.item = item.value; });
  const settled = h('input', { type: 'checkbox', checked: !s.payer && !s.planned, onchange: e => { s.payer = e.target.checked ? '' : me; s.planned = false; draw(true); } });
  const later = h('input', { type: 'checkbox', checked: s.planned, onchange: e => { s.planned = e.target.checked; s.payer = s.planned ? '' : me; draw(true); } });
  const sum = amountBox(s, '金額', refresh, (n, c) => byRate(n, c, s.pay));
  const extraBox = n => {
    const e = s.extra[n] = s.extra[n] || { amount: '', currency: '' }, now = e.currency || s.currency;
    const input = h('input', { 'aria-label': short(n) + '多出多少', class: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: e.amount });
    input.addEventListener('input', () => { if (input.selectionStart === input.value.length) input.value = typed(input.value); e.amount = input.value; e.currency = now; refresh(); });
    return h('div', { class: 'line' }, h('b', {}, short(n)), h('span', {}, input, data.currencies.length > 1 ? h('div', { class: 'coin light', role: 'group', 'aria-label': short(n) + '多出的幣別' },
      data.currencies.map(x => x.name).map(c => h('button', { type: 'button', 'aria-pressed': String(now === c), onclick: () => { e.currency = c; draw(true); } }, c))) : unit(now).trim()));
  };
  const more = h('input', { type: 'checkbox', checked: s.more, onchange: e => { s.more = e.target.checked; draw(true); } });
  refresh();
  return [h('header', {}, h('h1', {}, s.plan ? '實際付了多少？' : '記一筆消費'), h('div', { class: 'links' }, h('button', { type: 'button', class: 'link', onclick: () => openDebts() }, s.plan ? '還沒付，不記了' : '看誰欠誰'), !s.plan && meLink())),
    h('section', { class: 'card' }, sum, about),
    h('main', {}, errorBox(),
      h('div', { class: 'field' }, h('label', { for: 'item' }, '買了什麼'), item),
      field('類別', chips(data.types, s.type, v => { s.type = v; }, 4)),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));gap:12px' },
        field('怎麼付', chips(PAYS, s.pay, v => { s.pay = v; s.kept = null; }, 2)), dateField(s, s.planned && '預計哪天付')),
      field('誰先付', chips(data.names, s.payer, v => { s.payer = v; s.planned = false; }, row(data.names), true), h('div', {}, h('label', { class: 'check' }, settled, '當場就各付各的，沒有人欠錢'), !s.plan && h('label', { class: 'check' }, later, '還沒付錢，先記下來'))),
      field('誰要一起分', chips(data.names, s.share, v => { s.share = s.share.includes(v) ? s.share.filter(n => n !== v) : data.names.filter(n => n === v || s.share.includes(n)); }, row(data.names), true),
        h('label', { class: 'check' }, more, '有人說好要多出一點，例如加價住單人房')),
      s.more && h('section', { class: 'row extra' }, h('div', {}, h('h2', {}, '比其他人多出多少'), h('p', { class: 'muted' }, '填要多出的人就好。先扣掉多出的錢，剩下的再由大家平分。')), s.share.map(extraBox))),
    h('footer', {}, total, h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveSpend }, busy ? '儲存中' : '記下來'))];
}
function saveSpend() {
  const s = spend;
  error = !num(s.amount) ? '請先填金額。' : !s.item.trim() ? '請填買了什麼。' : !s.date ? '請選哪一天。' : !s.share.length ? '請選誰要一起分。' : s.more && !Object.keys(split(s).extra).length ? '請填誰要多出多少，或是把「有人說好要多出一點」取消。' : split(s).each < 0 ? '多出的錢加起來超過總金額了。' : '';
  if (error) { draw(true); document.querySelector('.error').scrollIntoView({ block: 'center' }); return; }
  send(async () => {
    const sent = { amount: num(s.amount), currency: s.currency, item: s.item, type: s.type, pay: s.pay, date: s.date, payer: s.payer, share: s.share, extra: split(s).extra, planned: s.planned };
    if (s.plan) sent.plan = s.plan;
    const r = await call('webSaveExpense', s.id, sent);
    saved = { form: s, sent, each: r.each, more: r.more, open: '', draft: '', given: {}, ids: {}, undo: newId() };
    spend = newSpend();
    view = 'saved';
  });
}

// ----- 記好之後 -----
function savedView() {
  const v = saved, s = v.sent, c = s.currency;
  const others = !s.payer ? [] : s.share.filter(n => n !== s.payer);
  const anyGiven = Object.keys(v.given).length > 0;
  const due = n => v.each + (v.more[n] || 0);
  const undo = () => send(async () => {
    // 原本是還沒付的消費，就改回還沒付
    if (s.plan) await call('webSaveExpense', v.undo, { ...s.plan, plan: { ...s, plan: undefined } }); else await call('webUndoExpense', v.undo, s);
    spend = v.form;
    spend.id = newId();
    view = 'spend';
  });
  const person = n => {
    const paid = v.given[n], left = due(n) - (paid ? paid.amount : 0);
    const status = !paid ? '要給 ' + money(due(n), c) : left > tiny(c) ? '給了 ' + fmt(paid.amount, c) + '，還欠 ' + money(left, c) : left < -tiny(c) ? '給了 ' + money(paid.amount, c) + '，多給 ' + fmt(-left, c) : '給完了';
    const line = h('div', { class: 'line' }, h('div', {}, h('b', {}, short(n)), h('div', { class: 'muted' }, status)),
      paid ? h('button', { type: 'button', class: 'small', disabled: busy, onclick: () => send(async () => {
        await call('webUndoRepayment', paid.undo, paid);
        delete v.given[n]; delete v.ids[n];
      }) }, '記錯了') : v.open !== n && h('button', { type: 'button', class: 'small', disabled: busy, onclick: () => { v.open = n; v.draft = fmt(due(n), c); draw(true); } }, '給現金'));
    if (v.open !== n || paid) return h('section', { class: 'row' }, line);
    const input = h('input', { 'aria-label': short(n) + '給了多少', class: 'text', inputmode: 'decimal', style: 'flex:1 1 0;min-width:0', value: v.draft });
    input.addEventListener('input', () => { v.draft = input.value; });
    return h('section', { class: 'row' }, line, h('div', { class: 'line' }, input, unit(c).trim(),
      h('button', { type: 'button', class: 'small solid', disabled: busy, onclick: () => {
        if (!num(v.draft)) { error = '請填給了多少。'; draw(true); return; }
        send(async () => {
          v.ids[n] = v.ids[n] || newId();
          const give = { from: n, to: s.payer, amount: num(v.draft), currency: s.currency, method: PAYS[0], date: s.date, by: me };
          const r = await call('webSaveRepayment', v.ids[n], give);
          v.given[n] = { ...give, amount: r.amount, undo: newId() };
          v.open = '';
        });
      } }, busy ? '儲存中' : '給了')));
  };
  return [h('div', { class: 'done' }, h('h1', {}, '記好了'),
      h('p', {}, s.item + '，' + money(s.amount, c) + '，' + (s.planned ? '還沒付錢' : !s.payer ? '當場各付各的' : short(s.payer) + '先付')),
      Object.keys(s.extra).length > 0 && h('p', {}, Object.keys(s.extra).map(n => short(n) + '多出 ' + money(s.extra[n].amount, s.extra[n].currency)).join('、')),
      !anyGiven && h('button', { type: 'button', class: 'link', disabled: busy, onclick: undo }, '寫錯了，拿回來改')),
    h('main', {}, errorBox(), s.planned && [h('h2', {}, '付錢之後，每個人要出'), s.share.map(n => h('section', { class: 'row' }, h('div', { class: 'line' }, h('b', {}, short(n)), money(due(n), c)))),
      h('p', { class: 'muted' }, '現在還不會算誰欠誰。付錢之後，到「看誰欠誰」找到這一筆，按「付了」。')], others.length > 0 && [
      h('div', {}, h('h2', {}, '有人現在就給' + short(s.payer) + '現金嗎？'), h('p', { class: 'muted' }, '沒有給完的會留在總欠款裡，之後再一起算。')),
      others.map(person)]),
    h('footer', {}, h('button', { type: 'button', class: 'half back', disabled: busy, onclick: () => openDebts() }, '看誰欠誰'),
      h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => go('spend') }, '再記一筆'))];
}

// ----- 誰欠誰 -----
function openDebts() {
  notice = '';
  if (spend && spend.plan) spend = newSpend();
  go('debts');
  call('webLoad').then(() => { if (view === 'debts') draw(true); }).catch(() => { if (view === 'debts') { error = '現在連不上，這是剛才的數字。'; draw(true); } });
}
function debtsView() {
  const mine = data.debts.filter(d => d.from === me), tome = data.debts.filter(d => d.to === me);
  const rest = data.debts.filter(d => d.from !== me);
  const sum = { amounts: Object.fromEntries(data.currencies.map(x => [x.name, tome.reduce((n, d) => n + d.amounts[x.name], 0)])) };
  const [main, ...more] = data.currencies.map(x => x.name);
  const pay = d => { repay = newRepay(d.from, d.to); go('repay'); };
  const plans = data.planned || [];
  const mineOf = p => {
    if (!p.share.includes(me)) return '';
    const more = Object.fromEntries(Object.entries(p.extra).map(([n, e]) => [n, inCurrency(e, p.currency, p.rate)]));
    return '，你要出 ' + money(eachOf(p.amount, more, p.share) + (more[me] || 0), p.currency);
  };
  const paid = p => { spend = { ...newSpend(), amount: typed(String(p.amount)), currency: p.currency, item: p.item, type: p.type, pay: p.pay, share: p.share.slice(), more: Object.keys(p.extra).length > 0, extra: Object.fromEntries(Object.entries(p.extra).map(([n, e]) => [n, { amount: typed(String(e.amount)), currency: e.currency }])), plan: p }; go('spend'); };
  const drop = p => { p.dropId = p.dropId || newId(); send(async () => { await call('webUndoExpense', p.dropId, p); notice = '「' + p.item + '」刪掉了。'; }); };
  const amount = (label, d) => h('div', {}, h('p', {}, label), h('p', { class: 'big' }, fmt(d.amounts[main], main), h('small', {}, unit(main))), more.map(c => h('p', { class: 'soft' }, c + '的話是 ' + money(d.amounts[c], c))));
  return [h('header', {}, h('h1', {}, '誰欠誰'), meLink()),
    mine.map(d => h('section', { class: 'card', style: 'margin-bottom:12px;gap:12px' }, amount('你還要給' + short(d.to), d),
      h('button', { type: 'button', class: 'white', onclick: () => pay(d) }, '我給' + short(d.to) + '錢了'))),
    !mine.length && h('section', { class: 'card' }, tome.length ? amount('大家總共還要給你', sum) : h('p', { style: 'font-size:20px;font-weight:700' }, data.debts.length ? '你現在沒有欠錢' : '現在大家都互不相欠')),
    h('main', {}, notice && h('p', { class: 'note' }, notice), errorBox(),
      rest.length > 0 && h('h2', {}, tome.length ? '誰還沒給' : '其他人'),
      rest.map(d => h('section', { class: 'row' }, h('div', { class: 'line' },
        h('div', {}, h('b', {}, short(d.from) + '要給' + (d.to === me ? '你' : short(d.to))), h('div', { class: 'muted' }, [main, ...more].map(c => money(d.amounts[c], c)).join('，或 '))),
        h('button', { type: 'button', class: 'small', 'aria-label': short(d.from) + '給' + short(d.to) + '錢了', onclick: () => pay(d) }, '給錢了')))),
      plans.length > 0 && [h('div', {}, h('h2', {}, '還沒付的'), h('p', { class: 'muted' }, '還沒有算進上面的數字。')),
        plans.map(p => h('section', { class: 'row' }, h('div', { class: 'line' },
          h('div', {}, h('b', {}, p.item), h('div', { class: 'muted' }, money(p.amount, p.currency) + mineOf(p))),
          h('button', { type: 'button', class: 'small', disabled: busy, 'aria-label': p.item + '付了', onclick: () => paid(p) }, '付了')),
        h('button', { type: 'button', class: 'link drop', disabled: busy, 'aria-label': p.item + '不用付了，刪掉', onclick: () => drop(p) }, '不用付了，刪掉')))]),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => go('spend') }, '記一筆消費'))];
}

// ----- 記一筆還錢 -----
function repayView() {
  const r = repay;
  const due = owed(r.from, r.to, r.currency), total = h('div', { class: 'total', 'aria-live': 'polite' });
  const refresh = () => {
    const rest = due - num(r.amount), a = short(r.from), b = short(r.to);
    total.replaceChildren(rest > tiny(r.currency) ? '記完，' + a + '還欠' + b : rest < -tiny(r.currency) ? '記完，變成' + b + '欠' + a : '記完，' + a + '和' + b,
      h('b', {}, Math.abs(rest) <= tiny(r.currency) ? '互不相欠' : money(Math.abs(rest), r.currency)));
  };
  const sum = amountBox(r, '給了多少錢', refresh, (n, c) => (due > tiny(r.currency) && Math.abs(due - n) <= tiny(r.currency) ? fmt(owed(r.from, r.to, c), c) : byRate(n, c, PAYS[0])));
  const other = h('input', { class: 'text', 'aria-label': '用什麼方式給', maxlength: '20', placeholder: '寫下用什麼方式給', value: r.other });
  other.addEventListener('input', () => { r.other = other.value; });
  const pick = (k, o) => v => { r.kept = null; if (v === r[o]) r[o] = r[k]; r[k] = v; };
  refresh();
  return [h('header', {}, h('h1', {}, '記一筆還錢'), h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => go('debts') }, '不記了')),
    h('section', { class: 'card' }, sum, due > tiny(r.currency) && h('button', { type: 'button', class: 'outline', onclick: () => { r.amount = fmt(due, r.currency); draw(true); } }, '全部還清，' + money(due, r.currency))),
    h('main', {}, errorBox(),
      field('誰給的', chips(data.names, r.from, pick('from', 'to'), row(data.names), true)),
      field('給了誰', chips(data.names, r.to, pick('to', 'from'), row(data.names), true)),
      field('怎麼給', chips(data.methods.concat(OTHER), r.method, v => { r.method = v; }, 3), r.method === OTHER && other),
      dateField(r)),
    h('footer', {}, total, h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveRepay }, busy ? '儲存中' : '記下來'))];
}
function saveRepay() {
  const r = repay, method = r.method === OTHER ? r.other.trim() : r.method;
  error = !num(r.amount) ? '請先填金額。' : !method ? '請寫下用什麼方式給。' : !r.date ? '請選哪一天。' : '';
  if (error) { draw(true); return; }
  send(async () => {
    const res = await call('webSaveRepayment', r.id, { from: r.from, to: r.to, amount: num(r.amount), currency: r.currency, method, date: r.date, by: me });
    const b = r.to === me ? '你' : short(r.to);
    notice = '記好了，' + short(r.from) + '給了' + b + ' ' + money(res.amount, r.currency) + '。' +
      ({ sent: '已經通知' + b + '。', none: b + '還沒有打開通知，請自己跟' + b + '說一聲。', failed: '通知沒有送出去，請自己跟' + b + '說一聲。' }[res.notice] || '');
    view = 'debts';
  });
}

// ----- 開始 -----
const VIEWS = { trips: tripsView, wait: waitView, who: whoView, mine: mineView, spend: spendView, saved: savedView, debts: debtsView, repay: repayView };
function draw(stay) {
  document.getElementById('app').replaceChildren(...VIEWS[view]().flat(3).filter(Boolean));
  if (!stay) window.scrollTo(0, 0);
}

// 沒有帶網址參數就打開：列出這支手機開過的旅行，或請他貼上網址
function tripsView() {
  const input = h('input', { id: 'url', class: 'text', autocomplete: 'off', placeholder: 'https://' });
  const known = trips();
  return [h('header', {}, h('h1', {}, known.length ? '要開哪一趟旅行？' : '旅行分帳')),
    h('main', {}, known.map(t => h('button', { type: 'button', class: 'chip name', style: 'min-height:56px', onclick: () => open(t) }, t.title || '還沒讀到名稱的旅行')),
      h('p', {}, known.length ? '要加入別的旅行，請貼上別人傳給你的完整網址。' : '請貼上別人傳給你的完整網址。貼一次就好，之後會記得。'),
      h('div', { class: 'field' }, h('label', { for: 'url' }, '網址'), input), errorBox()),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      const found = readTrip(input.value.replace(/^[^?]*/, ''));
      if (!found) { error = '這個網址不完整，請整串複製再貼一次。'; draw(true); return; }
      open(found);
    } }, '打開'))];
}
function waitView() {
  return [h('header', {}, h('h1', {}, '旅行分帳')), h('main', {}, error ? errorBox() : h('p', { class: 'muted' }, '讀取中'),
    error && h('button', { type: 'button', class: 'small wide', onclick: () => open(trip) }, '再試一次'), error && h('button', { type: 'button', class: 'link', onclick: () => go('trips') }, '開別的旅行'))];
}
function readTrip(query) { // 網址的 s 是哪一趟旅行，k 是通行碼，me 是第幾個人
  const at = new URLSearchParams(query), id = at.get('s') || '', key = at.get('k') || '';
  if (!/^[\w-]{20,200}$/.test(id) || !/^[\w-]+$/.test(key)) return null;
  const old = trips().find(t => t.id === id) || {};
  return { id, key, me: old.me || '', title: old.title || '', slot: at.get('me') };
}
function enter() {
  const known = data.names[/^\d+$/.test(trip.slot || '') ? Number(trip.slot) : -1] || trip.me;
  if (data.names.includes(known)) { choose(known); go(location.hash === '#debts' ? 'debts' : 'spend'); } else go('who');
}
async function open(which) {
  trip = which;
  spend = null; phone = 'unknown'; notice = ''; error = ''; data = null;
  // 先用上次的資料打開畫面，再在背後換成最新的
  try { data = JSON.parse(store.get('split_state_' + trip.id)); } catch (e) { data = null; }
  const fresh = !data;
  if (data) enter(); else go('wait');
  try {
    await call('webLoad');
    if (trip !== which) return;
    if (fresh || !data.names.includes(me)) enter();
    else if (view === 'debts' || view === 'who') draw(true);
  } catch (e) {
    if (trip === which && (fresh || /網址/.test(e.message))) { error = e.message; view = 'wait'; draw(); }
  }
  if (!data) return;
  phone = await checkPhone();
  if (view === 'mine') draw(true);
}
(function start() {
  const known = trips(), at = readTrip(location.search) || (known.length === 1 && known[0]);
  if (at) open(at); else go('trips');
})();
