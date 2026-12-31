// 這個網站不綁定哪一趟旅行。人名、幣別、類別、匯率都由那趟旅行的試算表告訴它（見 README 的「資料格式」）
const PAYS = ['現金', '刷卡'];
const OTHER = '其他';
const EVERYONE = '大家認領'; // 試算表用這個代表付了多少由每個人自己認領

let trip = null; // { id, key, me, title }，id 是那趟旅行的 Apps Script 部署作業 ID
let data = null;
let me = '';
let view = 'wait';
let busy = false;
let error = '';
let spend,
  repay,
  saved,
  order,
  claim,
  claimExtra,
  notice = '',
  phone = 'unknown';

// ----- 小工具 -----
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  });
  kids.flat(3).forEach(k => {
    if (k || k === 0) el.append(k);
  });
  return el;
}
const num = t => Number(String(t).replace(/[^\d.]/g, '')) || 0;
const digits = c => (data.currencies.find(x => x.name === c) || {}).digits || 0; // 這個幣別要顯示到小數第幾位
const fmt = (n, c) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits(c) });
const unit = c => ' ' + (data.currencies.find(x => x.name === c) || { unit: c }).unit;
const money = (n, c) => fmt(n, c) + unit(c);
const tiny = c => 0.5 / 10 ** digits(c); // 比這個還小就當作沒有差
const row = list => Math.min(5, Math.max(list.length, 2)); // 名字一排放幾個
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const store = {
  get(k) {
    try {
      return localStorage.getItem(k) || '';
    } catch (e) {
      return '';
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      /* 無痕模式可能不給存，網址裡也有記 */
    }
  }
};
function typed(value) {
  // 邊打邊加逗號
  const [a, ...b] = value.replace(/[^\d.]/g, '').split('.');
  return (a ? Number(a).toLocaleString('en-US') : b.length ? '0' : '') + (b.length ? '.' + b.join('').slice(0, 2) : '');
}
const trips = () => {
  try {
    return JSON.parse(store.get('split_trips')) || [];
  } catch (e) {
    return [];
  }
};
function saveTrip() {
  store.set('split_trips', JSON.stringify([trip].concat(trips().filter(t => t.id !== trip.id))));
}
const call = (name, ...args) => callTrip(trip, name, ...args);
async function callTrip(at, name, ...args) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  let result;
  try {
    // 內容型態用純文字，瀏覽器才不會先送一次 Apps Script 不會回答的詢問
    const res = await fetch('https://script.google.com/macros/s/' + at.id + '/exec', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key: at.key, name, args }),
      signal: stop.signal
    });
    result = await res.json();
  } catch (e) {
    throw new Error(
      name === 'webLoad' ? '現在連不上，請看一下網路。' : '沒有存到，網路可能不穩。你填的內容還在，請再按一次，不會重複記。'
    );
  } finally {
    clearTimeout(timer);
  }
  if (result.error)
    throw new Error(/[\u4e00-\u9fff]/.test(result.error) ? result.error : '試算表那邊出錯了，請再按一次，不會重複記。');
  const state = name === 'webLoad' ? result.value : result.value.state;
  if (state && trip && at.id === trip.id) keep(state);
  else if (state) {
    // 不是現在打開的那一團，只更新存起來的資料
    const old = parsed('split_state_' + at.id, {});
    store.set('split_state_' + at.id, JSON.stringify({ ...state, rides: state.rides || old.rides || [] }));
    store.set('split_trips', JSON.stringify(trips().map(t => (t.id === at.id ? { ...t, title: state.title } : t))));
  }
  return result.value;
}
function keep(state) {
  state.rides = state.rides || (data && data.rides) || []; // 時刻表只有讀取時會送
  data = state;
  trip.title = state.title;
  saveTrip();
  store.set('split_state_' + trip.id, JSON.stringify(state));
  document.title = state.title;
}
async function send(work) {
  if (busy) return;
  busy = true;
  error = '';
  draw(true);
  try {
    await work();
  } catch (e) {
    error = e.message;
  }
  busy = false;
  draw(true);
  if (error) {
    const el = document.querySelector('.error');
    if (el) el.scrollIntoView({ block: 'center' });
  }
}
function go(name) {
  view = name;
  error = '';
  draw();
}

// ----- 換畫面 -----
// 行程、大家的帳、我的花費、代購是同一層的分頁，用 toTab 切換。
// 其他每一頁都是從某一頁進去的（into），按「返回」或手機的返回鍵，就回到進來的那一頁（leave）。
// trail 是一路走過來的每一頁，瀏覽器的紀錄也記同樣的深度，兩邊才會一致。
let trail = [];
const address = () =>
  trip
    ? '?s=' + trip.id + (trip.solo ? '' : '&k=' + encodeURIComponent(trip.key) + (me ? '&me=' + data.names.indexOf(me) : ''))
    : location.pathname;
function into(name) {
  trail.push({ view, y: scrollY });
  history.pushState({ depth: trail.length }, '', location.href);
  sure = false;
  got = null;
  go(name);
}
function restore(to) {
  if (to.view === 'groups') return showGroups();
  view = to.view;
  error = '';
  sure = false;
  got = null;
  draw(true);
  window.scrollTo(0, to.y);
}
// from 是存好之後才離開的那一頁。如果這時候人已經自己離開了，就不用再退一次
// past 是不用再看的那一頁（例如剛刪掉的東西），直接跳過它
function leave(from, past) {
  if (from && view !== from) return;
  const skip = past && trail.length > 1 && trail[trail.length - 1].view === past;
  if (skip) trail.pop();
  const to = trail.pop();
  if (!to) return toTab('day');
  history.go(skip ? -2 : -1);
  restore(to);
}
function toTab(name) {
  const keep = trail.length && trail[0].view === 'groups' ? 1 : 0,
    extra = trail.length - keep; // 從「我的團」進來的，退到底還是回到「我的團」
  trail.length = keep;
  if (extra) history.go(-extra);
  sure = false;
  got = null;
  go(name);
}
addEventListener('popstate', e => {
  const depth = (e.state && e.state.depth) || 0;
  if (depth > trail.length) return history.back(); // 重新整理以前留下來的紀錄
  let to = null;
  while (trail.length > depth) to = trail.pop();
  history.replaceState(e.state, '', address());
  if (to) restore(to);
});
const backLink = (to = leave) =>
  h('button', { type: 'button', class: 'link back-link', disabled: busy, onclick: () => to() }, '返回');

// ----- 資料 -----
const debt = (a, b) => data.debts.find(d => d.from === a && d.to === b);
function owed(a, b, currency) {
  // a 還欠 b 多少，b 欠 a 就是負數
  const of = d => (d ? d.amounts[currency] || 0 : 0);
  return of(debt(a, b)) - of(debt(b, a));
}
function newSpend() {
  // 跟我的花費的紀錄是同一種表單，所以欄位也一樣
  return { ...newRecord(), trip: trip.id, share: data.names.slice(), type: data.types[0] };
}
// 只能記自己給出去的錢，所以給錢的人一定是自己
function newRepay(to) {
  const first = data.debts.find(d => d.from === me);
  return {
    id: newId(),
    amount: '',
    currency: seeIn(),
    from: me,
    to: to || (first && first.to) || data.names.find(n => n !== me),
    picks: [],
    method: data.methods[0],
    other: '',
    date: today(),
    auto: true
  };
}
function choose(name) {
  me = name;
  if (!trip.me) trip.first = true; // 第一次進這一團。去 Google 允許權限會離開網頁，所以跟著這一團一起存
  trip.me = name;
  saveTrip();
  history.replaceState(history.state, '', address());
  rememberUrl();
  spend = spend || newSpend();
}

// ----- 共用畫面 -----
const errorBox = () => error && h('p', { class: 'error', role: 'alert' }, error);
const meLink = () =>
  h(
    'button',
    {
      type: 'button',
      class: 'link',
      onclick: () => {
        notice = '';
        into('mine');
      }
    },
    '我是' + me
  );
function chips(list, value, pick, columns, name) {
  return h(
    'div',
    { class: 'grid', style: 'grid-template-columns:repeat(' + columns + ',minmax(0,1fr))' },
    list.map(v =>
      h(
        'button',
        {
          type: 'button',
          class: 'chip' + (name ? ' name' : ''),
          'aria-pressed': String(Array.isArray(value) ? value.includes(v) : v === value),
          onclick: () => {
            pick(v);
            draw(true);
          }
        },
        v
      )
    )
  );
}
// 訂單的錢換成跟總金額一樣的幣別
const inOrder = (o, e) =>
  e.currency === o.currency ? e.amount : e.currency === data.currencies[0].name ? e.amount * o.rate : e.amount / o.rate;
const orderTiny = o => {
  const home = data.currencies[data.currencies.length - 1];
  const n = 0.6 / 10 ** home.digits;
  return o.currency === home.name || !o.rate ? n : n / o.rate;
};
// 每個人付了多少、要分擔多少。多出的人先出多出的部分，剩下的再由大家平分
function shares(o) {
  const more = Object.fromEntries(Object.entries(o.extra).map(([n, e]) => [n, inOrder(o, e)]));
  const each = (o.amount - Object.values(more).reduce((x, y) => x + y, 0)) / o.share.length;
  const due = Object.fromEntries(o.share.map(n => [n, each + (more[n] || 0)]));
  const paid = {};
  (o.payer === EVERYONE ? o.payments : [{ name: o.payer, amount: o.amount, currency: o.currency }]).forEach(p => {
    paid[p.name] = (paid[p.name] || 0) + inOrder(o, p);
  });
  return { each, due, paid };
}
const orders = () => data.orders || [];
const sameOrder = (a, b) => a.item === b.item && a.date === b.date && a.amount === b.amount;
const findOrder = ref =>
  [orders(), data.spends || []]
    .flatMap(list => [list.find(o => o.row === ref.row && sameOrder(o, ref)), list.find(o => sameOrder(o, ref))])
    .find(Boolean);
// 按一下打開，長按做另一件事。放開時多出來的那一下不算
let held = false;
document.addEventListener(
  'pointerdown',
  () => {
    held = false;
  },
  true
);
document.addEventListener(
  'click',
  e => {
    if (held) {
      held = false;
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);
function pressable(open, hold) {
  let timer = 0,
    x = 0,
    y = 0,
    on = null;
  const stop = () => {
    clearTimeout(timer);
    if (on) on.classList.remove('pressing');
  };
  return {
    onclick: open,
    onpointerup: stop,
    onpointercancel: stop,
    onpointerleave: stop,
    oncontextmenu: e => e.preventDefault(),
    onpointermove: e => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop();
    },
    onpointerdown: e => {
      if (e.button) return;
      [x, y] = [e.clientX, e.clientY];
      stop();
      on = e.currentTarget;
      on.classList.add('pressing');
      timer = setTimeout(() => {
        held = true;
        stop();
        if (navigator.vibrate) navigator.vibrate(30);
        hold();
      }, 500);
    }
  };
}
// 重畫之後，標了 data-move 的東西從原本的位置和大小移到新的位置
function moving(work) {
  const all = () => [...document.querySelectorAll('[data-move]')],
    before = Object.fromEntries(all().map(el => [el.dataset.move, el.getBoundingClientRect()]));
  work();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  all().forEach(el => {
    const a = before[el.dataset.move],
      b = el.getBoundingClientRect();
    if (!a || (Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1)) return;
    el.style.transformOrigin = '0 0';
    el.animate(
      [
        {
          transform:
            'translate(' +
            (a.left - b.left) +
            'px,' +
            (a.top - b.top) +
            'px) scale(' +
            a.width / b.width +
            ',' +
            a.height / b.height +
            ')'
        },
        { transform: 'none' }
      ],
      { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
  });
}
// 剛做完的事可以馬上復原，留在畫面下面幾秒
let undoTimer = 0;
function hideUndo() {
  clearTimeout(undoTimer);
  document.querySelectorAll('.undo').forEach(el => el.remove());
}
function offerUndo(text, undo) {
  hideUndo();
  document.body.append(
    h(
      'div',
      { class: 'undo', role: 'status' },
      h('span', {}, text),
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            hideUndo();
            undo();
          }
        },
        '復原'
      )
    )
  );
  undoTimer = setTimeout(hideUndo, 6000);
}
// 在畫面下面說一句話，幾秒後不見
function say(text) {
  hideUndo();
  document.body.append(h('div', { class: 'undo', role: 'status' }, h('span', {}, text)));
  undoTimer = setTimeout(hideUndo, 3000);
}
// 只有圖示的按鈕，name 給看不到畫面的人聽
const ICONS = { share: 'M12 15V4M8 7.5 12 3.5l4 4M7 11H5.5v9.5h13V11H17' };
function iconButton(icon, name, onclick) {
  const space = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(space, 'svg'),
    path = document.createElementNS(space, 'path');
  Object.entries({
    viewBox: '0 0 24 24',
    width: 24,
    height: 24,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true'
  }).forEach(([k, v]) => svg.setAttribute(k, v));
  path.setAttribute('d', ICONS[icon]);
  svg.append(path);
  return h('button', { type: 'button', class: 'icon', 'aria-label': name, title: name, disabled: busy, onclick }, svg);
}
// ----- 每一筆消費還欠多少，由試算表那邊算好（見 README 的 owing） -----
const owing = () => data.owing || [];
const owingOf = o => owing().filter(l => l.row === o.row && l.item === o.item && l.date === o.date);
const lineKey = l => l.row + '|' + l.item + '|' + l.date;
const shortDay = d => d.slice(5).split('-').map(Number).join('/');
// 要給、要收的錢用哪一個幣別看，自己選，這支手機會記著。
// 大家的帳和代購各記各的，只有要給錢、收錢的畫面會用到；記帳和行程一律寫當初填的幣別。沒有匯率的那一筆只能看原本的幣別
const seeKey = where => 'split_see' + (where ? '_' + where : '');
const seeIn = where => data.currencies[store.get(seeKey(where)) === 'home' ? data.currencies.length - 1 : 0].name;
const inSee = (l, n) => (l.currency === seeIn() || !l.rate ? money(n, l.currency) : money(lineIn(l, n, seeIn()), seeIn()));
const owingSum = list =>
  inSee(
    list[0],
    list.reduce((t, l) => t + l.left, 0)
  ); // 同一筆消費的，幣別和匯率都一樣
const seeCoin = where =>
  data.currencies.length > 1 &&
  h(
    'div',
    { class: 'coin', role: 'group', 'aria-label': '用哪一個幣別看' },
    data.currencies.map((x, i) =>
      h(
        'button',
        {
          type: 'button',
          'aria-pressed': String(seeIn(where) === x.name),
          onclick: () => {
            store.set(seeKey(where), i ? 'home' : '');
            draw(true);
          }
        },
        x.name
      )
    )
  );
// 換成另一種幣別，用那一筆消費當天的匯率
const lineIn = (l, n, c) => (c === l.currency ? n : c === data.currencies[0].name ? n / l.rate : n * l.rate);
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
const convertTo = (n, currency, pay) => {
  const rate = data.rates[pay];
  return rate ? (currency === data.currencies[0].name ? n / rate : n * rate) : 0;
};
const byRate = (n, currency, pay) => fmt(convertTo(n, currency, pay) || n, currency);
function amountBox(form, label, refresh, convert) {
  const input = h('input', {
    'aria-label': label,
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '0',
    value: form.amount
  });
  input.addEventListener('input', () => {
    const end = input.selectionStart === input.value.length;
    if (end) input.value = typed(input.value);
    form.amount = input.value;
    refresh();
  });
  input.addEventListener('blur', () => {
    input.value = form.amount = typed(input.value);
  });
  return h(
    'div',
    { class: 'sum' },
    input,
    data.currencies.length > 1 &&
      h(
        'div',
        { class: 'coin' },
        data.currencies
          .map(x => x.name)
          .map(c =>
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(form.currency === c),
                onclick: () => {
                  switchCurrency(form, c, convert);
                  draw(true);
                }
              },
              c
            )
          )
      )
  );
}
function dateField(form) {
  const input = h('input', { id: 'date', class: 'text', type: 'date', value: form.date, max: lastDay(form) });
  input.addEventListener('change', () => {
    form.date = input.value;
    form.auto = false;
  });
  return h('div', { class: 'field' }, h('label', { for: 'date' }, '哪一天'), input);
}
const field = (label, ...kids) => h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', {}, label), kids);

// ----- 第一次打開：你是誰 -----
function whoView() {
  const changing = data.names.includes(me); // 已經有名字，是從「我是○○」按「換人」來的
  return [
    h('header', {}, h('h1', {}, '你是誰？'), backLink(changing ? () => go('mine') : showGroups)),
    h(
      'main',
      {},
      data.names.map(n =>
        h(
          'button',
          {
            type: 'button',
            class: 'chip name',
            style: 'min-height:56px',
            onclick: () => {
              if (!trip.me && trip.local === undefined) trip.local = 'ask'; // 第一次進這一團，問要不要開私人的試算表
              choose(n);
              notice = '';
              if (phone === 'on') savePhone().catch(() => {});
              if (changing) leave();
              else if (undecided()) go('keep');
              else welcome();
            }
          },
          n
        )
      )
    )
  ];
}

// 選好自己是誰之後：第一次進這一團，而且通知還可以打開，就先問通知，不然就看行程
async function welcome() {
  const first = trip.first,
    at = trip;
  delete trip.first;
  saveTrip(); // 只問一次
  if (first && phone === 'unknown' && seeing) await Promise.race([seeing, new Promise(ok => setTimeout(ok, 3000))]); // 手腳快的人選完了，瀏覽器還沒回答，等它一下
  if (trip !== at || !['who', 'keep'].includes(view)) return; // 等的時候已經離開了
  if (first && ['ask', 'install'].includes(phone)) go('notify');
  else solo('day');
}
function notifyView() {
  const next = text => wide(text, phone === 'install' ? 'solid' : '', () => solo('day'));
  return [
    h('header', {}, h('h1', {}, '收錢通知')),
    h(
      'main',
      {},
      errorBox(),
      phone === 'install'
        ? [installSteps(), next('繼續')]
        : [
            h('p', {}, '有人給你錢的時候告訴你。'),
            phone === 'ask' &&
              allowButton(() => {
                if (view === 'notify') solo('day');
              }),
            phone === 'blocked' && blockedNote(),
            next('之後再說')
          ]
    )
  ]; // 剛剛按了不允許，再問也不會跳出來
}

// ----- 我：換人、收錢通知 -----
// 第一次的通知那一頁也用這幾個
const wide = (text, cls, onclick) => h('button', { type: 'button', class: 'small wide ' + cls, disabled: busy, onclick }, text);
const allowButton = then =>
  wide(busy ? '設定中' : '允許通知', 'solid', () =>
    send(async () => {
      await turnOnPhone();
      then();
    })
  );
const installSteps = () => [
  h('p', {}, 'iPhone 要先加到主畫面：'),
  h(
    'ol',
    { class: 'steps' },
    h('li', {}, '用 Safari 打開這個網頁，按「分享」。'),
    h('li', {}, '選「加入主畫面」。'),
    h('li', {}, '從主畫面打開，再按右上角的「我是' + me + '」。')
  )
];
const blockedNote = () => h('p', { class: 'note' }, '通知被關掉了，請到手機設定打開這個網站的通知。');
function mineView() {
  const title = h('h2', {}, '收錢通知');
  const parts = {
    ask: () => [
      title,
      allowButton(() => {
        notice = '已經打開通知。';
      })
    ],
    on: () => [
      title,
      h('p', { class: 'note' }, notice || '已經打開通知。'),
      wide(busy ? '傳送中' : '試傳一則', '', () =>
        send(async () => {
          await call('webTestPush', me);
          notice = '已經送出，等幾秒看看。';
        })
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'link',
          disabled: busy,
          onclick: () =>
            send(async () => {
              await turnOffPhone();
              notice = '';
            })
        },
        '關掉通知'
      )
    ],
    install: () => [title, installSteps()],
    blocked: () => [title, blockedNote()],
    none: () => [h('p', { class: 'note' }, '這個瀏覽器不能收通知。')],
    unknown: () => []
  };
  return [
    h('header', {}, h('h1', {}, '我是' + me), backLink()),
    h(
      'main',
      {},
      errorBox(),
      parts[phone](),
      installButton(),
      h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => go('who') }, '換人')
    )
  ];
}

// ----- 記一筆消費 -----
function paidByMe(f) {
  // 自己付了多少，換成跟總金額一樣的幣別
  return f.settled ? num(f.amount) / (f.share.length || 1) : f.changed ? partOf(f) : num(f.amount);
}
// 是付清、付一部分還是還沒付，看數字就知道。沒有改過（changed）就是全付，會跟著總金額變
function paidKind(s, mine) {
  const near = (s.mineCurrency || s.currency) === s.currency ? 0 : num(s.amount) * 0.001; // 換算幣別會有零頭
  return s.settled || !s.changed ? '全部' : mine <= 0 ? '還沒付' : mine >= num(s.amount) - near ? '全部' : '一部分';
}
function mineBox(f, refresh, convert) {
  const own = f.changed && !f.settled,
    show = () => (own ? f.mine : f.amount),
    now = own ? f.mineCurrency || f.currency : f.currency;
  const box = smallAmount(
    '我付了多少',
    show(),
    now,
    v => {
      f.mineCurrency = now;
      f.mine = v;
      f.changed = true;
      refresh();
    },
    c => {
      if (c !== now) {
        f.mine = num(show()) ? convert(num(show()), c) : '';
        f.mineCurrency = c;
        f.changed = true;
      }
    }
  );
  const input = box.querySelector('input');
  if (f.settled)
    box.querySelectorAll('input,button').forEach(el => {
      el.disabled = true;
    });
  return {
    box,
    follow: () => {
      if (f.settled) input.value = num(f.amount) ? fmt(paidByMe(f), f.currency) : '';
      else if (!f.changed) input.value = f.amount;
    }
  };
}
// 小的金額輸入框，旁邊選幣別
function smallAmount(label, value, currency, type, pick) {
  const input = h('input', {
    'aria-label': label,
    class: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '0',
    value
  });
  input.addEventListener('input', () => {
    if (input.selectionStart === input.value.length) input.value = typed(input.value);
    type(input.value);
  });
  return h(
    'div',
    { class: 'small-amount' },
    input,
    data.currencies.length > 1
      ? h(
          'div',
          { class: 'coin light', role: 'group', 'aria-label': label + '的幣別' },
          data.currencies
            .map(x => x.name)
            .map(c =>
              h(
                'button',
                {
                  type: 'button',
                  'aria-pressed': String(currency === c),
                  onclick: () => {
                    pick(c);
                    draw(true);
                  }
                },
                c
              )
            )
        )
      : unit(currency).trim()
  );
}
const check = (text, on, change, off) =>
  h(
    'label',
    { class: 'check' + (off ? ' off' : '') },
    h('input', {
      type: 'checkbox',
      checked: on,
      disabled: Boolean(off),
      onchange: e => {
        change(e.target.checked);
        draw(true);
      }
    }),
    text
  );
// ----- 記一筆和修改共用的表單 -----
// 切換選項時不增減欄位，畫面才不會跳動；會展開的退稅放在最下面
const onlyMe = (f, me) => !me || (f.share.length === 1 && f.share[0] === me);
// 只有自己分、自己也付清了，就跟別人沒有關係，不用送到團裡
const isPrivate = (f, me) => onlyMe(f, me) && f.paid === '全部';
// at 是 { me, names, total, changed, more }。total 是頁尾的數字，changed 在內容變了的時候呼叫，more 放在最下面
function expenseForm(f, at) {
  const { me, names } = at,
    convert = (n, c) => byRate(n, c, ratePay(f)),
    back = h('b', {}),
    about = h('p', { class: 'soft' });
  if (onlyMe(f, me)) {
    f.flag = false;
    f.settled = false;
  }
  const mine = mineBox(f, () => refresh(), convert),
    low = h('input', {
      id: 'low',
      class: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      placeholder: '0',
      disabled: f.tax !== '兩種都有'
    });
  low.addEventListener('input', () => {
    f.low = low.value;
    refresh();
  });
  const refresh = () => {
    const n = num(f.amount),
      [first, second] = data.currencies.map(x => x.name),
      pay = ratePay(f),
      to = f.currency === first ? second : first;
    mine.follow();
    f.paid = paidKind(f, paidByMe(f));
    about.textContent = !second
      ? ''
      : data.rates[pay]
        ? '大約 ' + money(convertTo(n, to, pay), to) + '，' + data.rateNames[pay] + ' ' + data.rates[pay]
        : '現在讀不到匯率';
    const open = f.paid !== '全部',
      own = isPrivate(f, me);
    at.total.replaceChildren(
      own ? '只有我看得到' : open ? '還差' : f.flag ? '多出' : f.share.length ? f.share.length + ' 個人分，每人' : '還沒選誰要分',
      h(
        'b',
        {},
        own
          ? money(n, f.currency)
          : open
            ? money(Math.max(0, n - paidByMe(f)), f.currency)
            : f.flag
              ? '待認領'
              : f.share.length
                ? money(n / f.share.length, f.currency)
                : '—'
      )
    );
    if (f.tax !== '兩種都有') low.value = f.tax === '8%' ? Math.round(yen(f)).toLocaleString('en-US') : '0';
    else if (document.activeElement !== low) low.value = f.low;
    back.textContent = refundOf(f).toLocaleString('en-US') + ' ' + YEN;
    if (at.changed) at.changed();
  };
  const sum = amountBox(f, '總金額', refresh, convert);
  const item = h('input', {
    id: 'item',
    class: 'text',
    maxlength: '40',
    autocomplete: 'off',
    placeholder: '例如：拉麵晚餐',
    value: f.item
  });
  item.addEventListener('input', () => {
    f.item = item.value;
    refresh();
  });
  const date = dateField(f);
  date.addEventListener('change', () => {
    f.stop = stopOn(f);
    showWhen(f);
    refresh();
  });
  const alone = onlyMe(f, me),
    all = names.every(n => f.share.includes(n));
  refresh();
  return [
    h('section', { class: 'card' }, sum, about),
    h(
      'main',
      {},
      errorBox(),
      h('div', { class: 'field' }, h('label', { for: 'item' }, '買了什麼'), item),
      field(
        '類別',
        chips(
          data.types,
          f.type,
          v => {
            f.type = v;
          },
          4
        )
      ),
      h(
        'section',
        { class: 'box' },
        h('h2', {}, '我付了'),
        mine.box,
        h(
          'div',
          { class: 'grid pay' },
          field(
            '怎麼付',
            chips(
              PAYS,
              f.pay,
              v => {
                f.pay = v;
                f.rate = 0;
                f.kept = null;
              },
              2
            )
          ),
          date
        ),
        stopField(f)
      ),
      names.length > 0 &&
        h(
          'section',
          { class: 'box' },
          h(
            'div',
            { class: 'line' },
            h('h2', {}, '誰要一起分'),
            h(
              'button',
              {
                type: 'button',
                class: 'link',
                onclick: () => {
                  f.share = alone || !all ? names.slice() : [me];
                  draw(true);
                }
              },
              alone || !all ? '所有人' : '只有我'
            )
          ),
          chips(
            names,
            f.share,
            v => {
              f.share = f.share.includes(v) ? f.share.filter(n => n !== v) : names.filter(n => n === v || f.share.includes(n));
            },
            row(names),
            true
          ),
          h(
            'div',
            { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' },
            check(
              '有人要多出',
              f.flag,
              v => {
                f.flag = v;
              },
              alone
            ),
            check(
              '各付各的',
              f.settled,
              v => {
                f.settled = v;
              },
              alone
            )
          )
        ),
      (f.out || foreign()) === YEN &&
        h(
          'section',
          { class: 'box' },
          toggle('退稅', f.refund, v => {
            f.refund = v;
          }),
          f.refund && refundFields(f, refresh, low, back)
        ),
      at.more
    )
  ];
}
function spendView() {
  followNow(spend);
  const total = h('div', { class: 'total', 'aria-live': 'polite' });
  return [
    h('header', {}, h('h1', {}, '記一筆消費'), backLink()),
    expenseForm(spend, { me, names: data.names, total }),
    h(
      'footer',
      {},
      total,
      h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveSpend }, busy ? '儲存中' : '記下來')
    )
  ];
}
function saveSpend() {
  if (isPrivate(spend, me)) return saveOwn(spend);
  const s = spend,
    part = !s.settled && s.paid === '一部分';
  error = !num(s.amount)
    ? '請先填金額。'
    : !s.item.trim()
      ? '請填買了什麼。'
      : !s.settled && paidByMe(s) > num(s.amount) * 1.001
        ? '你付的錢超過總金額了。'
        : !s.date
          ? '請選哪一天。'
          : tooEarly(s)
            ? EARLY
            : !s.share.length
              ? '請選誰要一起分。'
              : '';
  if (error) {
    draw(true);
    document.querySelector('.error').scrollIntoView({ block: 'center' });
    return;
  }
  send(async () => {
    const open = !s.settled && s.paid !== '全部';
    const sent = {
      amount: num(s.amount),
      currency: s.currency,
      item: s.item.replace(/\s+/g, ' ').trim(),
      type: s.type,
      pay: s.pay,
      date: s.date,
      payer: s.settled || open ? '' : me,
      share: s.share,
      open,
      paid: part ? { amount: num(s.mine), currency: s.mineCurrency || s.currency } : null,
      by: me,
      flag: s.flag,
      stop: s.stop,
      extra: {}
    };
    const r = await call('webSaveExpense', s.id, sent);
    if (!r.open && open) sent.payer = me; // 填一部分，但其實付滿了
    const at = { row: r.row, item: sent.item, date: sent.date, amount: sent.amount };
    if (s.refund)
      store1({
        ...s,
        split: true,
        opened: { trip: trip.id, item: at.item, date: at.date, amount: at.amount, payer: sent.payer, open: r.open, sent }
      }); // 退稅是自己的事，另外記在我的花費
    spend = newSpend();
    if (r.open) return showOrder(at);
    saved = { form: s, sent, each: r.each, undo: newId() };
    view = 'saved';
  });
}

// ----- 開放訂單：每個人用自己的手機認領 -----
function showOrder(o) {
  order = { row: o.row, item: o.item, date: o.date, amount: o.amount };
  claim = claimExtra = null;
  notice = '';
  if (view === 'spend') go('order');
  else into('order');
}
const orderCall = (name, ...args) =>
  send(async () => {
    await call(name, newId(), { ...order }, ...args);
    claim = claimExtra = null;
  });
function orderView() {
  const o = findOrder(order);
  const head = h('header', {}, h('h1', {}, o && !o.open ? '這筆消費' : '這筆訂單'), backLink());
  if (!o) return [head, h('main', {}, errorBox(), h('p', { class: 'note' }, '找不到這筆，可能已經有人改過了。'))];
  const everyone = o.payer === EVERYONE,
    unpaid = everyone && o.left > orderTiny(o),
    c = o.currency;
  const { each, due, paid } = shares(o),
    extras = Object.keys(o.extra);
  const mine = onclick => h('button', { type: 'button', class: 'small', disabled: busy, onclick }, '修改');
  const line = (name, sub, right, button) =>
    h(
      'div',
      { class: 'line' },
      h('div', {}, h('b', {}, name), sub && h('div', { class: 'muted' }, sub)),
      h('div', { class: 'line-end' }, h('b', {}, right), button)
    );
  const convert = (n, to) => fmt(o.rate ? (to === data.currencies[0].name ? n / o.rate : n * o.rate) : n, to);

  const payments = everyone
    ? o.payments
    : o.payer && data.names.includes(o.payer)
      ? [{ name: o.payer, amount: o.amount, currency: c, date: o.date, pay: o.pay }]
      : [];
  const paidBox =
    payments.length > 0 &&
    h(
      'section',
      { class: 'box' },
      h('h2', {}, '已付'),
      payments.map(p =>
        line(
          p.name,
          shortDay(p.date) + ' ' + p.pay,
          money(p.amount, p.currency),
          everyone && p.name === me && mine(() => orderCall('webUndoPayment', p))
        )
      )
    );

  if (unpaid && !claim) claim = { id: newId(), amount: fmt(o.left, c), currency: c, pay: PAYS[0] };
  const payBox =
    unpaid &&
    h(
      'section',
      { class: 'box ask' },
      h('h2', {}, '我付了'),
      smallAmount(
        '我付了多少',
        claim.amount,
        claim.currency,
        v => {
          claim.amount = v;
        },
        to => switchCurrency(claim, to, convert)
      ),
      chips(
        PAYS,
        claim.pay,
        v => {
          claim.pay = v;
        },
        2
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'small solid-go',
          disabled: busy,
          onclick: () => {
            if (!num(claim.amount)) {
              error = '請填你付了多少。';
              draw(true);
              return;
            }
            orderCall('webClaimPayment', {
              name: me,
              amount: num(claim.amount),
              currency: claim.currency,
              pay: claim.pay,
              date: today()
            });
          }
        },
        busy ? '儲存中' : '記下來'
      )
    );

  const x = claimExtra;
  const extraBox =
    o.flag &&
    h(
      'section',
      { class: 'box' + (x || !unpaid ? ' ask' : '') },
      h('div', { class: 'line' }, h('h2', {}, x ? '我多出' : '多出'), h('span', { class: 'tag' }, '待認領')),
      x
        ? [
            smallAmount(
              '我多出多少',
              x.amount,
              x.currency,
              v => {
                x.amount = v;
              },
              to => {
                x.currency = to;
              }
            ),
            check('還有別人要多出', x.more, v => {
              x.more = v;
            }),
            h(
              'button',
              {
                type: 'button',
                class: 'small solid-go',
                disabled: busy,
                onclick: () => {
                  if (!num(x.amount)) {
                    error = '請填你多出多少。';
                    draw(true);
                    return;
                  }
                  orderCall('webClaimExtra', { name: me, amount: num(x.amount), currency: x.currency, more: x.more });
                }
              },
              busy ? '儲存中' : '記下來'
            )
          ]
        : [
            o.share.includes(me) &&
              h(
                'button',
                {
                  type: 'button',
                  class: 'small',
                  disabled: busy,
                  onclick: () => {
                    claimExtra = { amount: '', currency: c, more: false };
                    draw(true);
                  }
                },
                '我要多出'
              ),
            (!o.by || o.by === me) &&
              h(
                'button',
                { type: 'button', class: 'link', disabled: busy, onclick: () => orderCall('webDropExtra', me) },
                '沒有人要多出'
              )
          ]
    );

  const extraLines = extras.map(n =>
    line(n, '多出 ' + money(o.extra[n].amount, o.extra[n].currency), '', n === me && mine(() => orderCall('webUndoExtra', me)))
  );
  // 還在認領的要看得到大家，才知道還差誰。分好之後就只看跟自己有關的
  const shareBox = o.open
    ? extras.length > 0 && h('section', { class: 'box' }, h('h2', {}, '多出'), extraLines)
    : o.share.includes(me) &&
      h(
        'section',
        { class: 'box' },
        line(
          '你分擔的',
          o.extra[me] ? '多出 ' + money(o.extra[me].amount, o.extra[me].currency) : '',
          money(o.extra[me] ? due[me] : each, c)
        )
      );
  const lines = o.open ? [] : owingOf(o).filter(l => l.from === me || l.to === me),
    left = lines.filter(l => l.left),
    giving = left.filter(l => l.from === me),
    people = new Set(left.map(l => l.from)).size;
  const netBox =
    lines.length > 0 &&
    h(
      'section',
      { class: 'box' },
      lines.map(l => owedLine(l, line))
    );

  const whereBox = o.stop && stopField(o);

  // 還沒有別人認領的時候，可以整筆拿回來改
  const canEdit =
    o.open &&
    payments
      .map(p => p.name)
      .concat(extras)
      .every(n => n === me);
  const edit =
    canEdit &&
    h(
      'button',
      {
        type: 'button',
        class: 'link',
        disabled: busy,
        onclick: () =>
          send(async () => {
            await call('webRemoveOrder', newId(), { ...order }, me);
            const linked = records.find(r => r.opened && r.opened.trip === trip.id && isMine(o, r.opened)) || {}; // 連在一起的退稅資料也帶回來改
            if (linked.id) forget(linked.id);
            const all =
              o.payments.length === 1
                ? o.payments[0]
                : {
                    amount: fmt(
                      o.payments.reduce((t, p) => t + inOrder(o, p), 0),
                      c
                    ),
                    currency: c
                  };
            spend = {
              ...newSpend(),
              ...Object.fromEntries(
                ['refund', 'store', 'tax', 'low', 'fee', 'feeUnit'].filter(k => k in linked).map(k => [k, linked[k]])
              ),
              amount: typed(String(o.amount)),
              currency: c,
              item: o.item,
              type: o.type,
              pay: PAYS.includes(o.pay) ? o.pay : PAYS[0],
              date: o.date,
              auto: false,
              stop: o.stop || '',
              share: o.share,
              flag: o.flag || extras.length > 0,
              paid: !everyone ? '全部' : o.payments.length ? '一部分' : '還沒付',
              changed: everyone,
              settled: !everyone && o.payer !== me,
              mine: o.payments.length ? typed(String(all.amount)) : '',
              mineCurrency: o.payments.length ? all.currency : ''
            };
            view = 'spend';
          })
      },
      '改這筆'
    );

  const percent = Math.max(0, Math.min(100, 100 - (o.left / o.amount) * 100));
  return [
    head,
    h(
      'section',
      { class: 'card' },
      h('div', { class: 'line' }, h('b', {}, o.item), h('b', {}, '總共 ' + money(o.amount, c))),
      o.open && h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { style: 'width:' + percent + '%' })),
      h(
        'div',
        { class: 'sum' },
        h(
          'p',
          { class: 'state' },
          unpaid
            ? '還差 ' + money(o.left, c)
            : o.open
              ? '已付完'
              : giving.length
                ? '你要給 ' + owingSum(giving)
                : people
                  ? '還有 ' + people + ' 個人沒給你'
                  : lines.length
                    ? '已結清'
                    : '你沒有要給的，也沒有要收的'
        ),
        giving.length > 0 && seeCoin()
      ),
      o.flag && h('p', { class: 'soft' }, '多出待認領')
    ),
    h('main', {}, errorBox(), whereBox, paidBox, payBox, extraBox, shareBox, netBox, edit)
  ];
}

// 一個人在這筆消費還欠多少。用哪一次還錢結清的，自己可以取消
function owedLine(l, line) {
  const hit = v => v.item === l.item && v.date === l.date,
    repay = (data.repays || []).filter(r => r.from === l.from && r.to === l.to && r.items.some(hit)).pop();
  const with_ = repay ? repay.items.filter(v => !hit(v)).map(v => v.item) : [];
  const sub = [
    l.left && l.left < l.due - tiny(l.currency) && '原本 ' + inSee(l, l.due),
    repay && shortDay(repay.date) + ' ' + repay.method + (with_.length ? '，跟' + with_.join('、') + '一起給' : '')
  ]
    .filter(Boolean)
    .join('，');
  return line(
    (l.from === me ? '你' : l.from) + (l.left ? '要給' : '給') + (l.to === me ? '你' : l.to),
    sub,
    l.left ? inSee(l, l.left) : h('span', { class: 'tag calm' }, '已結清'),
    repay &&
      repay.date &&
      l.from === me &&
      h(
        'button',
        {
          type: 'button',
          class: 'small',
          disabled: busy,
          onclick: () => send(() => call('webUndoRepayment', newId(), { ...repay, by: me }))
        },
        '記錯了'
      )
  );
}

// ----- 記好之後 -----
function savedView() {
  const v = saved,
    s = v.sent,
    c = s.currency;
  const undo = () =>
    send(async () => {
      await call('webUndoExpense', v.undo, s);
      forget(v.form.id);
      spend = v.form;
      spend.id = newId();
      view = 'spend';
    });
  return [
    h(
      'div',
      { class: 'done' },
      h('h1', {}, '記好了'),
      h('p', {}, s.item + '，' + money(s.amount, c) + '，' + (!s.payer ? '各付各的' : s.payer + '先付')),
      s.payer && h('p', {}, s.share.length + ' 個人分，每人 ' + money(v.each, c)),
      h('button', { type: 'button', class: 'link', disabled: busy, onclick: undo }, '改這筆')
    ),
    h('main', {}, errorBox()),
    h(
      'footer',
      {},
      h('button', { type: 'button', class: 'half back', disabled: busy, onclick: () => openDebts() }, '大家的帳'),
      h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => go('spend') }, '再記一筆')
    )
  ];
}

// ----- 誰欠誰 -----
function openDebts() {
  notice = '';
  toTab('debts');
  call('webLoad')
    .then(() => {
      if (view === 'debts') draw(true);
    })
    .catch(() => {
      if (view === 'debts') {
        error = '現在連不上，這是剛才的數字。';
        draw(true);
      }
    });
}
function debtsView() {
  const mine = data.debts.filter(d => d.from === me),
    tome = data.debts.filter(d => d.to === me);
  const sum = {
    amounts: Object.fromEntries(data.currencies.map(x => [x.name, tome.reduce((n, d) => n + d.amounts[x.name], 0)]))
  };
  const main = seeIn();
  const pay = d => {
    repay = newRepay(d.to);
    into('repay');
  };
  const amount = (label, d) =>
    h(
      'div',
      {},
      h('p', {}, label),
      h('div', { class: 'sum' }, h('p', { class: 'big' }, fmt(d.amounts[main], main), h('small', {}, unit(main))), seeCoin())
    );
  const waiting = orders().filter(o => o.open),
    done = (data.spends || orders())
      .filter(o => !o.open)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.row - a.row));
  // 這一筆跟自己的關係：我還要給多少，或是還有幾個人沒給我
  const state = o => {
    const lines = owingOf(o),
      own = lines.filter(l => l.from === me),
      get = lines.filter(l => l.to === me && l.left);
    if (own.some(l => l.left)) return h('span', { class: 'tag' }, '你要給 ' + owingSum(own));
    return !own.length && !lines.some(l => l.to === me)
      ? null
      : get.length
        ? h('span', { class: 'tag' }, get.length + ' 個人沒結清')
        : h('span', { class: 'tag calm' }, '已結清');
  };
  const pending = o =>
    h(
      'button',
      { type: 'button', class: 'box ask', onclick: () => showOrder(o) },
      h('span', { class: 'line' }, h('b', {}, o.item), h('b', {}, money(o.amount, o.currency))),
      h(
        'div',
        { class: 'bar dark', 'aria-hidden': 'true' },
        h('div', { style: 'width:' + Math.max(0, Math.min(100, 100 - (o.left / o.amount) * 100)) + '%' })
      ),
      h(
        'div',
        { class: 'tags' },
        o.left > orderTiny(o) && h('span', { class: 'tag' }, '還差 ' + money(o.left, o.currency)),
        o.flag && h('span', { class: 'tag' }, '多出待認領')
      )
    );
  return [
    tripHead('debts'),
    waiting.length > 0 && h('div', { class: 'waiting' }, h('h2', {}, '待認領'), waiting.map(pending), h('h2', {}, '欠款')),
    mine.map(d =>
      h(
        'section',
        { class: 'card', style: 'margin-bottom:12px;gap:12px' },
        amount('你還要給' + d.to, d),
        h('button', { type: 'button', class: 'white', onclick: () => pay(d) }, '給錢了')
      )
    ),
    !mine.length &&
      h(
        'section',
        { class: 'card' },
        tome.length
          ? amount('大家總共還要給你', sum)
          : h('p', { style: 'font-size:20px;font-weight:700' }, '你沒有要給的，也沒有要收的')
      ),
    h(
      'main',
      {},
      notice && h('p', { class: 'note' }, notice),
      errorBox(),
      tome.length > 0 && h('h2', {}, '還沒給你'), // 別人之間的不用看
      tome.map(d =>
        h(
          'section',
          { class: 'row' },
          h(
            'div',
            { class: 'line' },
            h('div', {}, h('b', {}, d.from + '要給你'), h('div', { class: 'muted' }, money(d.amounts[main], main)))
          )
        )
      ),
      done.length > 0 && [
        h('h2', {}, '消費'),
        done.map(o =>
          h(
            'button',
            { type: 'button', class: 'row done-order', onclick: () => showOrder(o) },
            h(
              'span',
              {},
              h('b', {}, o.item),
              h('span', { class: 'muted' }, shortDay(o.date) + '，總共 ' + money(o.amount, o.currency))
            ),
            state(o)
          )
        )
      ]
    ),
    h(
      'footer',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'go half',
          onclick: () => {
            notice = '';
            if (!num(spend.amount) && !spend.item) spend = newSpend();
            into('spend');
          }
        },
        '記一筆消費'
      )
    )
  ];
}

// ----- 記一筆還錢 -----
function repayView() {
  const r = repay,
    c = r.currency,
    lines = owing().filter(l => l.from === me && l.to === r.to && l.left);
  const picked = r.picks.map(k => lines.find(l => lineKey(l) === k)).filter(Boolean);
  const sum = cur => picked.reduce((t, l) => t + lineIn(l, l.left, cur), 0);
  const due = owed(me, r.to, c),
    total = h('div', { class: 'total', 'aria-live': 'polite' }),
    short = {};
  const pick = list => {
    r.picks = lines.filter(l => list.includes(lineKey(l))).map(lineKey);
    r.kept = null;
  };
  const rows = lines.map(l => {
    const key = lineKey(l),
      note = (short[key] = h('span', { class: 'short' }));
    return h(
      'button',
      {
        type: 'button',
        role: 'checkbox',
        class: 'pick',
        'aria-checked': String(r.picks.includes(key)),
        onclick: () => {
          pick(r.picks.includes(key) ? r.picks.filter(k => k !== key) : r.picks.concat(key));
          const now = lines.filter(x => r.picks.includes(lineKey(x)));
          r.amount = now.length
            ? fmt(
                now.reduce((t, x) => t + lineIn(x, x.left, c), 0),
                c
              )
            : '';
          draw(true);
        }
      },
      h('span', { class: 'tick', 'aria-hidden': 'true' }),
      h('span', { class: 'what' }, h('b', {}, l.item), h('span', { class: 'muted' }, shortDay(l.date))),
      h('span', { class: 'cost' }, h('b', {}, money(lineIn(l, l.left, c), c)), note)
    );
  });
  const refresh = () => {
    const n = num(r.amount),
      rest = due - n;
    total.replaceChildren(
      rest > tiny(c) ? '記完，你還欠' + r.to : rest < -tiny(c) ? '記完，變成' + r.to + '欠你' : '記完，你和' + r.to,
      h('b', {}, Math.abs(rest) <= tiny(c) ? '互不相欠' : money(Math.abs(rest), c))
    );
    let left = n; // 照順序放進選的那幾筆，給得不夠的那一筆會寫還差多少
    picked.forEach(l => {
      const need = lineIn(l, l.left, c),
        lack = need - Math.max(0, left);
      left -= need;
      short[lineKey(l)].textContent = n && lack > tiny(c) * 1.01 * picked.length ? '還差 ' + money(Math.min(lack, need), c) : '';
    });
  };
  const box = amountBox(r, '給了多少錢', refresh, (n, to) =>
    fmt(
      picked.length && Math.abs(sum(c) - n) <= tiny(c)
        ? sum(to)
        : due > tiny(c) && Math.abs(due - n) <= tiny(c)
          ? owed(me, r.to, to)
          : num(byRate(n, to, PAYS[0])),
      to
    )
  );
  const other = h('input', {
    class: 'text',
    'aria-label': '用什麼方式給',
    maxlength: '20',
    placeholder: '寫下用什麼方式給',
    value: r.other
  });
  other.addEventListener('input', () => {
    r.other = other.value;
  });
  const names = data.names.filter(n => n !== me);
  refresh();
  return [
    h('header', {}, h('h1', {}, '記一筆還錢'), backLink()),
    h(
      'section',
      { class: 'card' },
      box,
      due > tiny(c) &&
        h(
          'button',
          {
            type: 'button',
            class: 'outline',
            onclick: () => {
              pick(lines.map(lineKey));
              r.amount = fmt(due, c);
              draw(true);
            }
          },
          '全部還清，' + money(due, c)
        )
    ),
    h(
      'main',
      {},
      errorBox(),
      field(
        '我給了誰',
        chips(
          names,
          r.to,
          v => {
            if (v !== r.to) {
              r.to = v;
              r.amount = '';
              pick([]);
            }
          },
          Math.min(4, Math.max(names.length, 2)),
          true
        )
      ),
      lines.length > 0 && field('結哪幾筆（選填）', h('div', { class: 'picks' }, rows)),
      field(
        '怎麼給',
        chips(
          data.methods.concat(OTHER),
          r.method,
          v => {
            r.method = v;
          },
          3
        ),
        r.method === OTHER && other
      ),
      dateField(r)
    ),
    h(
      'footer',
      {},
      total,
      h('button', { type: 'button', class: 'go', disabled: busy, onclick: saveRepay }, busy ? '儲存中' : '記下來')
    )
  ];
}
function saveRepay() {
  const r = repay,
    method = r.method === OTHER ? r.other.trim() : r.method;
  error = !num(r.amount)
    ? '請先填金額。'
    : !method
      ? '請寫下用什麼方式給。'
      : !r.date
        ? '請選哪一天。'
        : tooEarly(r)
          ? EARLY
          : '';
  if (error) {
    draw(true);
    return;
  }
  send(async () => {
    const items = owing()
      .filter(l => l.from === me && l.to === r.to && r.picks.includes(lineKey(l)))
      .map(({ row, item, date }) => ({ row, item, date }));
    const res = await call('webSaveRepayment', r.id, {
      from: me,
      to: r.to,
      amount: num(r.amount),
      currency: r.currency,
      method,
      date: r.date,
      by: me,
      items
    });
    notice =
      '記好了，你給了' +
      r.to +
      ' ' +
      money(res.amount, r.currency) +
      (res.done && res.done.length ? '，結清' + res.done.join('、') : '') +
      '。' +
      ({ sent: '已經通知' + r.to + '。', none: '請自己跟' + r.to + '說一聲。', failed: '請自己跟' + r.to + '說一聲。' }[
        res.notice
      ] || ''); // 不說原因：別人有沒有開通知是他自己的事
    leave('repay');
  });
}

// ----- 開始 -----
const VIEWS = () => ({
  hello: helloView,
  groups: groupsView,
  new: newView,
  join: joinView,
  connect: connectView,
  solo: soloView,
  quick: quickView,
  edit: editView,
  refund: refundView,
  day: dayView,
  stop: stopView,
  buy: buyView,
  buyer: buyerView,
  rule: ruleView,
  item: itemView,
  buyEdit: buyEditView,
  photo: photoView,
  keep: keepView,
  share: shareView,
  wait: waitView,
  who: whoView,
  notify: notifyView,
  skills: skillsView,
  mine: mineView,
  spend: spendView,
  saved: savedView,
  order: orderView,
  debts: debtsView,
  repay: repayView
}); // 有些畫面在別的檔案，用到時才找
const offlineBar = () =>
  !navigator.onLine &&
  h('p', { class: 'offline', role: 'status' }, data && trip ? '現在沒有網路，看到的是上次的資料。' : '現在沒有網路。');
['online', 'offline'].forEach(name =>
  addEventListener(name, () => {
    // 填到一半的時候不要動到輸入框
    const bar = document.querySelector('.offline'),
      now = offlineBar();
    if (bar) bar.remove();
    if (now) document.getElementById('app').prepend(now);
    if (name === 'online' && trip && !trip.solo && data)
      call('webLoad')
        .then(() => {
          if (['debts', 'day'].includes(view)) draw(true);
        })
        .catch(() => {});
  })
);
function draw(stay) {
  if (view !== 'join') closeCamera();
  const parts = [VIEWS()[view]()].flat(4).filter(Boolean),
    rest = parts.findIndex(el => !el.matches('header, .tabs, .days, .keep'));
  // 每一頁最上面的標題、分頁、日期和總共多少錢（keep）留在原位，只有中間會捲
  document
    .getElementById('app')
    .replaceChildren(...[offlineBar(), h('div', { class: 'stuck' }, parts.slice(0, rest)), ...parts.slice(rest)].filter(Boolean));
  document.documentElement.style.setProperty('--top', document.querySelector('.stuck').offsetHeight + 'px');
  if (!stay) {
    hideUndo();
    window.scrollTo(0, 0);
  }
}

function waitView() {
  return [
    h('header', {}, h('h1', {}, '旅遊錢錢助手')),
    h(
      'main',
      {},
      error ? errorBox() : h('p', { class: 'muted' }, '讀取中'),
      error && h('button', { type: 'button', class: 'small wide', onclick: () => openTrip(trip) }, '再試一次'),
      error && h('button', { type: 'button', class: 'link', onclick: showGroups }, '我的團')
    )
  ];
}
function readTrip(query) {
  // 網址的 s 是哪一趟旅行，k 是通行碼，me 是第幾個人
  const at = new URLSearchParams(query),
    id = at.get('s') || '',
    key = at.get('k') || '';
  if (!/^[\w-]{20,200}$/.test(id) || !/^[\w-]+$/.test(key)) return null;
  const old = trips().find(t => t.id === id) || {};
  return { id, key, me: old.me || '', title: old.title || '', local: old.local, first: old.first, slot: at.get('me') };
}
// 主畫面圖示的捷徑：打開那一團之後直接到那一頁
let goTo = '';
function shortcut() {
  const to = goTo;
  goTo = '';
  if (putBack()) return true;
  if (!['quick', 'day', 'buy'].includes(to)) return false;
  toTab('day'); // 返回的時候要有地方可以回去
  if (to === 'quick') quick = newRecord();
  if (to !== 'day') solo(to);
  return true;
}
function enter() {
  const known = data.names[/^\d+$/.test(trip.slot || '') ? Number(trip.slot) : -1] || trip.me;
  if (!data.names.includes(known)) return go('who');
  choose(known);
  if (undecided() && location.hash !== '#debts') return go('keep');
  if (!shortcut()) solo(location.hash === '#debts' ? 'debts' : 'day'); // 先到分頁，從那裡去哪一頁都是一步
}
// 不能取名叫 open，會蓋掉瀏覽器的 window.open，Google 的視窗就跳不出來
async function openTrip(which) {
  if (connected()) loadGoogle(); // 在團裡記自己的帳時，也要能更新權限
  if (view === 'groups') {
    trail = [{ view, y: scrollY }];
    history.pushState({ depth: 1 }, '', location.href);
  }
  trip = which;
  if (which.solo) return openSolo(which);
  spend = null;
  phone = 'unknown';
  notice = '';
  error = '';
  data = null;
  // 先用上次的資料打開畫面，再在背後換成最新的
  try {
    data = JSON.parse(store.get('split_state_' + trip.id));
  } catch (e) {
    data = null;
  }
  const fresh = !data;
  if (data) {
    seePhone();
    enter();
  } else go('wait');
  try {
    await call('webLoad');
    if (trip !== which) return;
    if (fresh || !data.names.includes(me)) enter();
    else if (['debts', 'who', 'day'].includes(view)) draw(true);
  } catch (e) {
    if (trip === which && (fresh || /網址/.test(e.message))) {
      error = e.message;
      view = 'wait';
      draw();
    }
  }
  if (!data || trip !== which) return;
  await seePhone();
}
// 通知現在的狀態。有上次的資料就先問瀏覽器，不等試算表回來，選完名字才來得及決定要不要問通知
let seeing = null;
function seePhone() {
  const at = trip;
  return (seeing = checkPhone()
    .then(p => {
      if (trip === at) {
        phone = p;
        if (view === 'mine') draw(true);
      }
    })
    .catch(() => {}));
}
function start() {
  showDev();
  checkDev();
  returning = lastPlace();
  if (!returning) hideDev();
  if (!returning) history.replaceState({ depth: 0 }, '', location.href);
  const back = backFromGoogle(),
    query = new URLSearchParams(location.search),
    id = query.get('s');
  const last = ['quick', 'day', 'buy'].includes(query.get('go')) && trips().find(t => t.solo || t.me); // 長按圖示的捷徑，用上次的那一團
  if (last) goTo = query.get('go');
  const known = isIPhone && fromHome && !returning && !location.hash && trips().some(t => t.id === id && (t.solo || t.me)); // iPhone 的圖示帶著那一團的網址，加入過了就先選團
  const at =
    !back &&
    !known &&
    (returning && !returning.trip
      ? null
      : (returning && trips().find(t => t.id === returning.trip)) ||
        last ||
        trips().find(t => t.solo && t.id === id) ||
        readTrip(location.search));
  records.forEach(r => {
    if (!r.trip && trips().length) r.trip = trips()[0].id;
  }); // 以前沒有分團的紀錄
  if (at) openTrip(at);
  else {
    const failed = error;
    const p = returning;
    returning = null;
    showGroups();
    if (p && !back) {
      returning = p;
      putBack();
    }
    if (!trips().length && !introduced() && !back && view === 'groups') go('hello'); // 第一次打開，先說明會問哪些權限
    if (failed) {
      error = failed;
      draw();
    }
    if (back && !failed) syncNow();
  }
  cleanPhotos();
  refreshTrips().then(() => {
    if (connected()) syncNow();
  });
}
