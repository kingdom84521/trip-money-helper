// 自己的帳：我的團、我的花費、退稅。每一團各算各的，不會混在一起。
// 資料存在這支手機，每分鐘同步到自己的 Google 試算表，一團一個分頁（見 google.js）。
// 一起的團裡跟自己有關的消費，會從那一團的資料自動帶過來，不用記兩次。
// 「只有我」的團（solo: true）沒有 Apps Script，設定和匯率都由這裡處理，存成跟一起的團一樣的格式。
const GUIDE = 'https://github.com/kingdom84521/trip-money-helper#開始一趟新的旅行';
const TWD = { name: '台幣', unit: '元', digits: 0, code: 'TWD' };
// 一起的團只給幣別的名稱，沒有給代碼。名稱跟 templates/new-trip.json 的一樣
const CODES = {
  日圓: 'JPY',
  韓元: 'KRW',
  美金: 'USD',
  歐元: 'EUR',
  英鎊: 'GBP',
  泰銖: 'THB',
  馬來幣: 'MYR',
  新加坡幣: 'SGD',
  越南盾: 'VND',
  港幣: 'HKD',
  人民幣: 'CNY',
  澳幣: 'AUD',
  台幣: 'TWD'
};
const NO_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];
const START = {
  names: [],
  types: ['餐飲', '交通', '門票活動', '購物', '住宿', '機票', '其他'],
  methods: [],
  currencies: [{ name: '日圓', unit: '日圓', digits: 0, code: 'JPY' }, TWD],
  rates: {},
  rateNames: {},
  debts: [],
  orders: [],
  spends: []
};
const YEN = '日圓',
  LIMIT = 5000; // 同一家店同一天，未稅滿 5,000 日圓才能退稅
const TAXES = ['10%', '8%', '兩種都有'];

let records = parsed('split_solo', []);
let edit = null,
  quick = null,
  got = null,
  sure = false,
  joining = '',
  sharing = null,
  fresh = null,
  moneys = [];
const saveRecords = () => store.set('split_solo', JSON.stringify(records));
const stateOf = t => (t ? parsed('split_state_' + t.id, null) : null);
const myTrips = () => trips().filter(t => (t.solo || t.me) && stateOf(t));
const mineHere = () => records.filter(r => r.trip === trip.id);
// 暫時換到另一團算東西，算完換回來
function within(t, work) {
  const kept = [trip, data, me];
  [trip, data, me] = [t, stateOf(t) || START, t.me || ''];
  try {
    return work();
  } finally {
    [trip, data, me] = kept;
  }
}
const tripOf = r => trips().find(t => t.id === r.trip);
function put(r) {
  r.at = Date.now();
  records = records.filter(x => x.id !== r.id).concat(r);
  saveRecords();
}

const foreign = () => data.currencies[0].name;
const home = () => (data.currencies[1] || data.currencies[0]).name;
const cash = money;
// 換成外幣和本國幣兩種數字。rate 是 1 塊外幣換多少本國幣，沒有就是 0
const both = (n, currency, rate, out) =>
  currency === out ? { out: n, home: rate ? n * rate : null } : { out: rate ? n / rate : null, home: n };
const rateOf = r => (data.currencies.length === 1 ? 1 : r.rate || data.rates[r.pay] || 0);
const day = d => {
  const [y, m, n] = d.split('-').map(Number);
  return m + '/' + n + '（' + '日一二三四五六'[new Date(y, m - 1, n).getDay()] + '）';
};

// ----- 退稅 -----
const yen = r => {
  const m = both(num(r.amount), r.currency, rateOf(r), r.out || foreign());
  return (r.out || foreign()) === YEN ? m.out || 0 : 0;
};
function taxParts(r) {
  // 付的是含稅價，拆成未稅和稅
  const all = yen(r),
    low = r.tax === '8%' ? all : r.tax === '兩種都有' ? Math.min(all, num(r.low)) : 0;
  const tax = Math.floor(((all - low) * 10) / 110 + (low * 8) / 108);
  return { net: all - tax, tax };
}
function refundOf(r) {
  const { net, tax } = taxParts(r);
  return Math.max(0, Math.floor(tax - (r.feeUnit === '%' ? (net * num(r.fee)) / 100 : num(r.fee))));
}
const shopKey = r => r.date + ' ' + r.store.trim();
// 同一家店同一天算在一起
function shops() {
  const all = {};
  mineHere()
    .filter(r => r.refund && r.store.trim() && num(r.amount))
    .forEach(r => {
      (all[shopKey(r)] = all[shopKey(r)] || { key: shopKey(r), date: r.date, store: r.store.trim(), list: [] }).list.push(r);
    });
  return Object.values(all)
    .map(s => {
      const net = s.list.reduce((t, r) => t + taxParts(r).net, 0),
        left = LIMIT - net;
      const state =
        left > 0
          ? '未達門檻'
          : s.list.every(r => r.got !== undefined)
            ? '已收到'
            : s.list.every(r => r.customs)
              ? '海關已確認'
              : '等海關確認';
      return {
        ...s,
        left,
        state,
        paid: s.list.reduce((t, r) => t + yen(r), 0),
        back: s.list.reduce((t, r) => t + (r.got !== undefined ? r.got : refundOf(r)), 0)
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}
const shopState = r => {
  const s = shops().find(x => x.key === shopKey(r));
  return s ? s.state : '待填';
};

// ----- 自己付了多少、分擔多少 -----
// o 是團裡的一筆消費，算出來的數字是那筆消費的幣別。還沒分攤的，分擔是 null
function mineOf(o, me, state) {
  const out = state.currencies[0].name;
  const same = e => (e.currency === o.currency ? e.amount : e.currency === out ? e.amount * o.rate : e.amount / o.rate);
  const more = Object.values(o.extra).reduce((t, e) => t + same(e), 0);
  const share = !o.share.includes(me) ? 0 : (o.amount - more) / o.share.length + (o.extra[me] ? same(o.extra[me]) : 0);
  const paid =
    o.payer === me
      ? o.amount
      : o.payer === EVERYONE
        ? o.payments.filter(p => p.name === me).reduce((t, p) => t + same(p), 0)
        : state.names.includes(o.payer) || o.open
          ? 0
          : share;
  return { paid, share: o.open ? null : share };
}
const isMine = (o, ref) => o.item === ref.item && o.date === ref.date && Math.abs(o.amount - ref.amount) < 0.001;
// 畫面和試算表共用的清單：在這一團自己記的，加上團裡跟自己有關的
function entries() {
  const list = [],
    taken = [],
    seen = {},
    spends = data.spends || [];
  mineHere().forEach(r => {
    const amount = num(r.amount);
    let paid =
        r.split && r.settled
          ? amount / (r.share.length || 1)
          : !r.split || r.paid === '全部'
            ? amount
            : r.paid === '還沒付'
              ? 0
              : partOf(r),
      share = r.split ? null : amount,
      back = r.got !== undefined ? r.got : 0;
    const o = r.opened && spends.find(x => isMine(x, r.opened) && !taken.includes(x.row));
    if (o) {
      taken.push(o.row);
      const m = mineOf(o, me, data);
      share = m.share;
      if (r.opened.payer === EVERYONE || r.opened.open || r.settled) paid = m.paid;
      if (r.opened.amount < amount - 0.001) back = 0; // 退的錢已經從大家要分的金額扣掉了
    }
    list.push({
      id: r.id,
      r,
      date: r.date,
      item: r.item,
      type: r.type,
      amount,
      currency: r.currency,
      pay: r.pay,
      rate: (o && o.rate) || rateOf(r),
      out: r.out || foreign(),
      paid,
      share,
      back,
      stop: r.stop || (o && o.stop) || '',
      split: r.split,
      open: r.split && (!o || o.open)
    });
  });
  spends
    .filter(o => !taken.includes(o.row))
    .forEach(o => {
      const m = mineOf(o, me, data);
      if (!m.paid && !m.share && !(o.open && o.share.includes(me))) return;
      const key = 'g:' + o.date + ':' + o.item + ':' + o.amount;
      seen[key] = (seen[key] || 0) + 1;
      list.push({
        id: key + ':' + seen[key],
        date: o.date,
        item: o.item,
        type: o.type,
        amount: o.amount,
        currency: o.currency,
        pay: o.pay,
        rate: o.rate,
        out: foreign(),
        paid: m.paid,
        share: m.share,
        back: 0,
        stop: o.stop || '',
        o,
        split: true,
        open: o.open,
        payer: o.payer === EVERYONE ? '' : o.payer === me ? '我' : data.names.includes(o.payer) ? o.payer : ''
      });
    });
  return list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
const partOf = r => {
  const c = r.mineCurrency || r.currency;
  if (c === r.currency) return num(r.mine);
  const m = both(num(r.mine), c, r.rate || data.rates[ratePay(r)] || 0, r.out || foreign());
  return (r.currency === (r.out || foreign()) ? m.out : m.home) || 0;
};
// 我花了多少：照付錢時的幣別分開加，不換算。還沒開放分攤的，先算自己付的；拿到的退稅是當地的錢，從那邊扣掉
const partIn = e => (e.share === null ? e.paid : e.share);
function spentIn(list) {
  const sum = Object.fromEntries(data.currencies.map(x => [x.name, 0]));
  list.forEach(e => {
    sum[e.currency] = (sum[e.currency] || 0) + partIn(e);
  });
  return sum;
}
function spent() {
  const list = entries(),
    sum = spentIn(list);
  sum[foreign()] -= list.reduce((t, e) => t + (e.out === foreign() ? e.back : 0), 0);
  return sum;
}
// 有花的幣別才寫，例如「1,700 日圓、351 元」
const sumText = sum =>
  Object.entries(sum)
    .filter(([, n]) => n)
    .map(([c, n]) => money(n, c))
    .join('、') || money(0, foreign());
const missingOf = r =>
  [!r.item.trim() && '名稱待填', r.split && !r.opened && '還沒開放分攤', r.refund && !r.store.trim() && '退稅待填'].filter(
    Boolean
  );

// ----- 同步 -----
// 換手機時把紀錄帶回來：試算表裡有、手機沒有，或是比較新的
function newer(list, found, t) {
  found
    .filter(r => r && r.id)
    .forEach(r => {
      const old = list.find(x => x.id === r.id);
      if (!old || old.at < r.at) list = list.filter(x => x.id !== r.id).concat({ ...r, trip: r.trip || t.id });
    });
  return list;
}
// google.js 用這些知道有哪些團、每一團要寫什麼。有哪些分頁見 sheets.js
const BOOK = {
  before: () => syncPhotos(), // 先存圖片，試算表才有圖片的網址
  trips: () => myTrips().filter(t => !t.local), // local 是選了只存在手機的，或是還沒選的
  pages: t =>
    PAGES(t).map(p => ({
      always: ALWAYS.includes(p.key) || (t.solo && p.key === 'plan'),
      open: Boolean(p.open),
      check: p.check,
      read: p.read && ((...args) => p.read(t, ...args)),
      key: t.id + (p.key && ':' + p.key),
      title: p.title,
      unit: p.key === 'owe' && within(t, () => decimals(foreign()) + '" ' + foreign() + '"'),
      about: p.key
        ? { id: BOOK.idOf(t) + ':' + p.key }
        : t.solo
          ? { id: t.id, title: t.title, solo: true, currencies: stateOf(t).currencies }
          : { id: BOOK.idOf(t) },
      headers: within(t, p.headers),
      lines: () => within(t, p.lines),
      bring: p.bring && (found => p.bring(found, t))
    })),
  idOf: t => (t.solo ? t.id : t.id.slice(-10)),
  fileName: (t, open) => t.title + (open ? '' : ' 我的花費'), // open 是公開的那一份
  overview: (t, col, from) => within(t, () => overviewFormulas(t, col, from)),
  bringOld: found => bringOld(found), // 舊的試算表裡的紀錄（見 sheets.js）
  isOpen: t => Boolean(trip && trip.id === t.id),
  loaded: t => Boolean(t.solo || stateOf(t).spends),
  join: t => (t.solo ? null : joinProps(t)),
  // 一起的團：先放進清單，再讀大家的帳。讀不到也沒關係，點進去會再讀一次
  addShared: async ({ id, key, me: name, title }) => {
    if (trips().some(t => t.id === id)) return;
    const t = { id, key, me: name, title, local: false };
    store.set('split_trips', JSON.stringify(trips().concat(t)));
    await callTrip(t, 'webLoad').catch(() => {});
  },
  addSolo: a => addTrip({ id: a.id, title: a.title }, a.currencies)
};
// 這一團的試算表，直接打開那一個分頁
function sheetUrl(t, key = '') {
  const id = (link.files || {})[BOOK.idOf(t) + (t.solo && key === ':plan' ? OPEN : '')],
    tab = (link.tabs || {})[t.id + key];
  return id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' + (tab ? '#gid=' + tab.sheet : '') : '';
}
async function syncNow() {
  const done = await syncSheet(BOOK);
  if (['solo', 'groups'].concat(trip && trip.solo ? 'day' : []).includes(view) && !busy) draw(true);
  return done;
}
let synced = '';
setInterval(() => {
  if (document.hidden || !connected()) return;
  const text = JSON.stringify([records, buys, link.removed, link.gone, myTrips().map(t => [t.title, stateOf(t).spends])]);
  // 只有自己的團，行程可能在試算表改過，所以每次都讀
  if (text === synced && !(trip && trip.solo) && !waitingPhotos().length) {
    if (view === 'solo') draw(true);
    return;
  }
  syncNow().then(ok => {
    if (ok) synced = text;
  });
}, 60000);
// 連接，並且把現在這一團存到自己的試算表。then 是連好之後要去的地方
const connect = then =>
  send(async () => {
    const was = trip && trip.local;
    await allowed();
    await still();
    if (!trips().length) listed = false; // 還沒有團就再找一次
    if (trip) {
      trip.local = false;
      saveTrip();
    }
    if (await syncNow()) {
      if (then) then();
      else view = trip ? 'solo' : 'groups';
      return;
    }
    if (trip) {
      trip.local = was;
      saveTrip();
    }
    throw new Error(syncError || '試算表沒有建好，請再按一次。');
  });
// 記東西的時候順便更新快過期的權限
function renew() {
  if (connected() && tokenLeft() < 300000 && navigator.onLine)
    askGoogle()
      .then(syncNow)
      .catch(() => {
        syncError = '要重新連接。';
        if (view === 'solo') draw(true);
      });
}
function syncText() {
  if (!connected() || (trip && trip.local)) return '只存在這支手機';
  if (syncing) return '同步中';
  const n = Math.floor((Date.now() - (link.at || 0)) / 60000);
  return tokenLeft() < 0 || syncError
    ? '重新連接'
    : n < 1
      ? '剛剛同步'
      : n < 60
        ? n + ' 分鐘前同步'
        : Math.floor(n / 60) + ' 小時前同步';
}

// ----- 換畫面 -----
function solo(name) {
  // 現在這一團裡自己的畫面
  if (name === 'groups') return showGroups();
  notice = '';
  loadGoogle();
  if (['day', 'debts', 'solo', 'buy'].includes(name)) toTab(name);
  else into(name);
}
function showGroups() {
  trip = null;
  data = START;
  me = '';
  notice = '';
  sure = false;
  history.replaceState(history.state, '', location.pathname);
  if (trail.length) history.go(-trail.length);
  trail = [];
  document.title = '旅遊錢錢助手';
  loadGoogle();
  go('groups');
}
async function refreshTrips() {
  // 把每一團換成最新的，自己分擔的金額才會對
  await Promise.all(
    trips()
      .filter(t => !t.solo && (!trip || t.id !== trip.id))
      .map(t => callTrip(t, 'webLoad').catch(() => {}))
  );
  if (view === 'groups' && !busy) draw(true);
}
// 同一團的兩頁共用上面這一塊，切換時位置不會動
function tripHead(on) {
  const tab = (text, name, onclick) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        'aria-selected': String(on === name),
        onclick: () => {
          if (on !== name) onclick();
        }
      },
      text
    );
  return [
    h(
      'header',
      {},
      h('h1', { class: 'title' }, data.title),
      h(
        'div',
        { class: 'links' },
        h('button', { type: 'button', class: 'link', disabled: busy, onclick: showGroups }, '我的團'),
        !trip.solo && meLink()
      )
    ),
    h(
      'div',
      { class: 'tabs', role: 'tablist' },
      tab('行程', 'day', () => solo('day')),
      !trip.solo && tab('大家的帳', 'debts', () => openDebts()),
      tab('我的花費', 'solo', () => solo('solo')),
      tab('代購', 'buy', () => solo('buy'))
    )
  ];
}

// ----- 我的團 -----
function groupsView() {
  checkDev(); // 打開 app 之後才連接 Google 的，在這裡讀
  const waiting = s => (s.orders || []).filter(o => o.open).length;
  const card = at => {
    const s = stateOf(at),
      sum = s && (at.solo || at.me) && within(at, () => sumText(spent()));
    return h(
      'div',
      { class: 'trip' },
      h(
        'button',
        { type: 'button', class: 'open', disabled: busy, onclick: () => openTrip(at) },
        h(
          'span',
          { class: 'line' },
          h('b', {}, at.title || '還沒讀到名稱的旅行'),
          s && waiting(s) > 0 && h('span', { class: 'tag' }, waiting(s) + ' 筆待認領')
        ),
        s && h('span', { class: 'muted' }, (at.solo ? '只有我' : s.names.length + ' 個人') + (sum ? '，我花了 ' + sum : ''))
      ),
      iconButton('share', '分享' + at.title, () => {
        sharing = at;
        notice = '';
        into('share');
      })
    );
  };
  return [
    h('header', {}, h('h1', { onclick: tapDev }, '我的團')),
    h(
      'main',
      {},
      errorBox(),
      notice && h('p', { class: 'note' }, notice),
      !trips().length && connectBox(),
      trips().map(card),
      installButton(),
      h('button', { type: 'button', class: 'link', onclick: openSkills }, '用 AI 幫忙排行程、記帳'),
      devSwitch()
    ),
    h(
      'footer',
      {},
      h('button', { type: 'button', class: 'half back', onclick: () => into('join') }, '加入別人的團'),
      h('button', { type: 'button', class: 'go half', onclick: openNew }, '開新的團')
    )
  ];
}

// ----- 開新的團 -----
async function openNew() {
  fresh = fresh || { title: '', money: '日圓（JPY）' };
  into('new');
  if (moneys.length) return;
  try {
    moneys = (await (await fetch('templates/new-trip.json')).json()).lists['幣別'];
    if (view === 'new') draw(true);
  } catch (e) {
    /* 讀不到就只有日圓可以選 */
  }
}
// 開團的時候只有自己。要跟別人一起，開好之後在「分享」裡變成一起的團
function newView() {
  const title = plain(
    'title',
    '名稱',
    fresh.title,
    v => {
      fresh.title = v;
    },
    { placeholder: '例如：檳城', maxlength: '30' }
  );
  const pick = h(
    'select',
    {
      id: 'money',
      class: 'text',
      onchange: e => {
        fresh.money = e.target.value;
      }
    },
    (moneys.length ? moneys : [fresh.money]).map(m => h('option', { value: m }, m))
  );
  pick.value = fresh.money;
  return [
    h('header', {}, h('h1', {}, '開新的團'), backLink()),
    h(
      'main',
      {},
      errorBox(),
      h(
        'section',
        { class: 'box' },
        title,
        h('div', { class: 'field' }, h('label', { for: 'money' }, '當地的錢'), pick),
        h(
          'button',
          { type: 'button', class: 'small solid-go', disabled: busy, onclick: createSolo },
          busy ? '建立試算表中' : connected() ? '開團' : '連接 Google 試算表並開團'
        )
      )
    )
  ];
}
// 開團的時候就把試算表連好、分頁都建好，才進得去。沒有連好就當作還沒開
function createSolo() {
  if (!fresh.title.trim()) {
    error = '請填名稱。';
    draw(true);
    return;
  }
  const [, name, code] = /^(.+)（([A-Z]{3})）$/.exec(fresh.money),
    there = code === 'TWD' ? null : { name, unit: name, digits: NO_CENTS.includes(code) ? 0 : 2, code };
  let made = null;
  send(async () => {
    await allowed();
    made = addTrip({ id: 'solo-' + newId(), title: fresh.title.trim() }, there ? [there, TWD] : [TWD]);
    await still();
    if (await syncNow()) return;
    store.set('split_trips', JSON.stringify(trips().filter(t => t.id !== made.id)));
    link.gone = (link.gone || []).concat(made.id);
    saveLink(); // 建到一半的分頁，下次同步時刪掉
    made = null;
    throw new Error(syncError || '試算表沒有建好，請再按一次。');
  }).then(() => {
    if (made) {
      fresh = null;
      openTrip(made);
    }
  });
}
// 有權限而且還沒過期，不然就問 Google。要在按下按鈕時呼叫
const allowed = () => (tokenLeft() > 60000 && link.token ? Promise.resolve() : askGoogle());
// 一起的團：先確定真的連得到那份試算表，才打開。own 是開團的人，自己的試算表也要一起連好。from 是要變成一起的團的「只有我」的團
function linkShared(own, from) {
  const found = readTrip(joining.replace(/^[^?]*/, ''));
  if (!found) {
    error = '這個網址不完整，請整串複製再貼一次。';
    draw(true);
    return;
  }
  let ok = false;
  send(async () => {
    if (own) {
      await allowed();
      if (!connected() && !(await syncNow())) throw new Error(syncError);
    }
    const state = await callTrip(found, 'webLoad');
    if (!state.names.length) throw new Error('試算表還沒有填成員，請先在「分帳設定」填名字。');
    if (from) {
      await still();
      turnShared(from, found, state);
    }
    found.title = state.title;
    if (own) found.local = false; // 開團的人已經連好了
    store.set('split_state_' + found.id, JSON.stringify(state));
    ok = true;
  }).then(() => {
    if (ok) {
      joining = '';
      openTrip(found);
    }
  });
}
function addTrip({ id, title }, currencies) {
  const t = { id, key: '', me: '', title, solo: true };
  store.set('split_state_' + id, JSON.stringify({ ...START, title, currencies }));
  store.set(
    'split_trips',
    JSON.stringify(
      trips()
        .filter(x => x.id !== id)
        .concat(t)
    )
  );
  return t;
}
function openSolo(t) {
  data = stateOf(t);
  me = '';
  saveTrip();
  history.replaceState(history.state, '', address());
  document.title = data.title;
  if (!shortcut()) solo('day');
  soloRates(t);
  syncNow();
}
// 台灣銀行牌告匯率，資料來自 FinMind。跟一起的團用同一個來源和同樣的規則：現金用現金賣出，刷卡用即期賣出
async function soloRates(t) {
  let state = stateOf(t);
  if (state.currencies.length === 1) return;
  const from = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  try {
    const last = (
      await (
        await fetch(
          'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate&data_id=' +
            state.currencies[0].code +
            '&start_date=' +
            from
        )
      ).json()
    ).data.pop();
    const cash = last.cash_sell > 0,
      spot = last.spot_sell > 0,
      set = k => [k ? last.cash_sell : last.spot_sell, k ? '台銀現金賣出' : '台銀即期賣出'];
    const [a, b] = [set(cash), set(!spot)];
    state = stateOf(t); // 等匯率的時候，行程可能已經同步過了
    Object.assign(state, { rates: { 現金: a[0], 刷卡: b[0] }, rateNames: { 現金: a[1], 刷卡: b[1] } });
  } catch (e) {
    return;
  }
  store.set('split_state_' + t.id, JSON.stringify(state));
  if (trip && trip.id === t.id) {
    data = state;
    if (view === 'solo' && !busy) draw(true);
  }
}
function dropSolo() {
  // 只有沒有任何紀錄的團可以刪
  if (!sure) {
    sure = true;
    draw(true);
    return;
  }
  const id = trip.id;
  store.set('split_trips', JSON.stringify(trips().filter(t => t.id !== id)));
  try {
    localStorage.removeItem('split_state_' + id);
  } catch (e) {
    /* 刪不掉也不影響 */
  }
  link.gone = (link.gone || []).concat(id);
  saveLink();
  showGroups();
}
// 「只有我」的團要給別人：只是給人看就分享試算表；要一起分帳，就在公開的那一份裝好 Apps Script，變成一起的團
function shareSoloView() {
  const url = sheetUrl(sharing, ':plan');
  return [
    h('header', {}, h('h1', { class: 'title' }, '分享' + sharing.title), backLink()),
    h(
      'main',
      {},
      errorBox(),
      h(
        'section',
        { class: 'box' },
        h('h2', {}, '給別人看'),
        url && qrCode(url),
        url && copyLink(url),
        notice && h('p', { class: 'note' }, notice),
        h('p', {}, '打開公開的試算表，按右上角的「共用」。裡面只有行程，別人看不到我的花費和代購。'),
        url
          ? h('a', { class: 'small', href: url, target: '_blank', rel: 'noopener' }, '打開公開的試算表')
          : h(
              'button',
              {
                type: 'button',
                class: 'small',
                disabled: busy,
                onclick: () =>
                  send(async () => {
                    await allowed();
                    await still();
                    if (!(await syncNow())) throw new Error(syncError);
                  })
              },
              busy ? '連接中' : '先連接 Google 試算表'
            )
      ),
      h(
        'section',
        { class: 'box' },
        h('h2', {}, '一起分帳'),
        h('p', {}, '在公開的試算表照說明設定，再把它給你的網址貼在這裡。我的花費和代購還是只有自己看得到。'),
        h(
          'button',
          { type: 'button', class: 'small', onclick: () => window.open(GUIDE, '_blank', 'noopener') },
          '看怎麼設定試算表'
        ),
        plain(
          'url',
          '試算表給你的網址',
          joining,
          v => {
            joining = v;
          },
          { placeholder: 'https://', maxlength: '500' }
        ),
        h(
          'button',
          { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => linkShared(true, sharing) },
          busy ? '連接中' : '變成一起的團'
        )
      )
    )
  ];
}
const still = async () => {
  while (syncing) await new Promise(ok => setTimeout(ok, 200));
}; // 等正在進行的同步做完
function turnShared(from, found, state) {
  const names = state.currencies.map(c => c.name),
    old = BOOK.idOf(from),
    id = found.id.slice(-10);
  if (stateOf(from).currencies.some(c => !names.includes(c.name)))
    throw new Error(
      '試算表的「分帳設定」要選跟這一團一樣的幣別：' +
        stateOf(from)
          .currencies.map(c => c.name)
          .join('、') +
        '。'
    );
  const move = r => (r.trip === from.id ? { ...r, trip: found.id, at: Date.now() } : r);
  records = records.map(move);
  saveRecords();
  buys = buys.map(move);
  saveBuys();
  done = { ...done, [found.id]: done[from.id] || {} };
  store.set(doneKey(), JSON.stringify(done));
  if ((link.files || {})[old]) {
    link.files[id] = link.files[old];
    delete link.files[old];
    link.turned = { ...link.turned, [old]: id };
    ['', ':buy'].forEach(k => {
      if (link.tabs[old + k]) link.tabs[found.id + k] = link.tabs[old + k];
    });
    ['', ':buy', ':plan'].forEach(k => delete link.tabs[old + k]);
    saveLink();
  }
  store.set('split_trips', JSON.stringify(trips().filter(t => t.id !== from.id)));
  try {
    localStorage.removeItem('split_state_' + from.id);
  } catch (e) {
    /* 刪不掉也不影響 */
  }
}
// QR code 直接在手機上產生（vendor/qrcode.js），網址裡有通行碼，不會傳到別的地方
function qrCode(url) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  const n = code.getModuleCount(),
    dots = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (code.isDark(y, x)) dots.push('M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z');
  const space = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(space, 'svg'),
    path = document.createElementNS(space, 'path');
  Object.entries({
    viewBox: '0 0 ' + (n + 8) + ' ' + (n + 8),
    role: 'img',
    'aria-label': '分享的 QR code',
    'shape-rendering': 'crispEdges'
  }).forEach(([k, v]) => svg.setAttribute(k, v));
  path.setAttribute('d', dots.join(''));
  svg.append(path);
  return h('div', { class: 'qr' }, svg);
}
const copyLink = url =>
  h(
    'button',
    {
      type: 'button',
      class: 'small wide',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(url);
          notice = '已經複製了。';
        } catch (e) {
          notice = url;
        }
        draw(true);
      }
    },
    '複製分享連結'
  );
function shareView() {
  if (sharing.solo) return shareSoloView();
  const url = location.origin + location.pathname + '?s=' + sharing.id + '&k=' + encodeURIComponent(sharing.key);
  return [
    h('header', {}, h('h1', { class: 'title' }, '分享' + sharing.title), backLink()),
    h(
      'main',
      {},
      qrCode(url),
      h('p', { class: 'note' }, '掃了就能加入，只給同團的人。'),
      copyLink(url),
      notice && h('p', { class: 'note' }, notice)
    )
  ];
}

// ----- 連接試算表 -----
function connectBox() {
  if (connected())
    return h(
      'section',
      { class: 'box' },
      h('h2', {}, '沒有找到以前的團'),
      h('p', {}, '先在原本的手機打開 app，讓它同步一次，再回來找。'),
      h(
        'button',
        { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => connect() },
        busy ? '尋找中' : '再找一次'
      )
    );
  return h(
    'section',
    { class: 'box' },
    h('h2', {}, '連接 Google 試算表'),
    h('p', {}, '以前用過的話，會把自己的團都帶回來。'),
    h('button', { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => connect() }, busy ? '連接中' : '連接')
  );
}
// 每一團各自選：私人的記帳要存在自己的試算表，還是只存在這支手機。之後在「我的花費」右上角可以改成存試算表
const undecided = () => !trip.solo && (trip.local === 'ask' || (trip.local !== true && !connected()));
function keepBoxes(then, phoneOnly) {
  return [
    h(
      'section',
      { class: 'box' },
      h('h2', {}, '存在我的試算表'),
      h('p', {}, '在你自己的 Google 帳號開一份，只有你看得到。有總覽，換手機也不會不見。'),
      h(
        'button',
        { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => connect(then) },
        busy ? '建立試算表中' : '開一份試算表'
      )
    ),
    phoneOnly &&
      h(
        'section',
        { class: 'box' },
        h('h2', {}, '只存在這支手機'),
        h('p', {}, '不用連接 Google，但是沒有總覽。換手機或清除瀏覽器資料，紀錄就會不見。'),
        h('button', { type: 'button', class: 'small', disabled: busy, onclick: phoneOnly }, '只存在手機')
      )
  ];
}
function keepView() {
  loadGoogle();
  return [
    h('header', {}, h('h1', {}, '你的私人記帳')),
    h(
      'main',
      {},
      h('p', {}, '不用跟大家分的花費和代購要存在哪裡？'),
      errorBox(),
      keepBoxes(welcome, () => {
        trip.local = true;
        saveTrip();
        welcome();
      })
    )
  ];
}
function connectView() {
  return [tripHead('solo'), h('main', {}, errorBox(), keepBoxes())];
}

// ----- 我的花費 -----
function soloView() {
  const all = entries(),
    t = spent(),
    back = shops()
      .filter(s => s.state !== '未達門檻' && s.state !== '已收到')
      .reduce((n, s) => n + s.back, 0);
  const todo = mineHere()
    .filter(r => missingOf(r).length)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const status = syncText(),
    press = !connected() || trip.local ? () => go('connect') : status === '重新連接' ? connect : null;
  const row = (e, cls, tags) =>
    h(
      'button',
      { type: 'button', class: 'row entry ' + cls, onclick: () => openEntry(e) },
      h(
        'span',
        { class: 'line' },
        h('b', {}, e.item || '還沒填名稱'),
        h('b', { class: 'amount' }, cash(e.share === null ? e.amount : e.share, e.currency))
      ),
      h(
        'span',
        { class: 'line' },
        h(
          'span',
          { class: tags ? 'muted amount' : 'muted' },
          tags
            ? day(e.date)
            : e.split
              ? '總共 ' + cash(e.amount, e.currency) + (e.payer && e.payer !== '我' ? '，' + e.payer + '先付' : '')
              : [e.type, e.pay].filter(Boolean).join('，')
        ),
        h(
          'span',
          { class: 'tags' },
          (tags || [e.open && '還沒分攤']).filter(Boolean).map(x => h('span', { class: 'tag' }, x)),
          !tags &&
            [!e.open && e.split && '分帳', e.r && e.r.refund && '退稅']
              .filter(Boolean)
              .map(x => h('span', { class: 'tag calm' }, x))
        )
      ),
      e.stop && h('span', { class: 'muted' }, e.stop)
    );
  const done = all.filter(e => !todo.includes(e.r)),
    days = [...new Set(done.map(e => e.date))];
  const planned = (data.plan || []).map(p => p.date);
  return [
    tripHead('solo'),
    h(
      'section',
      { class: 'card keep' },
      h(
        'div',
        { class: 'line' },
        h('span', { class: 'soft' }, '我花了'),
        press
          ? h('button', { type: 'button', class: 'soft under', disabled: busy, onclick: () => press() }, status)
          : h('span', { class: 'soft' }, status)
      ),
      h(
        'div',
        { class: 'each' },
        data.currencies.map(x =>
          h('p', { class: 'big' }, fmt(t[x.name], x.name), h('small', {}, ' ' + (x.code || CODES[x.name] || x.name)))
        )
      ),
      mineHere().some(r => r.refund) &&
        h(
          'button',
          { type: 'button', class: 'white between', onclick: () => solo('refund') },
          h('span', {}, '預計退稅'),
          h('span', {}, back.toLocaleString('en-US') + ' ' + YEN)
        )
    ),
    h(
      'main',
      {},
      errorBox(),
      notice && h('p', { class: 'note' }, notice),
      syncError && connected() && h('p', { class: 'error' }, syncError),
      todo.length > 0 && [
        h('h2', {}, '待整理'),
        todo.map(r =>
          row(
            { ...all.find(e => e.id === r.id), share: null },
            'ask',
            missingOf(r).filter(x => x !== '名稱待填')
          )
        )
      ],
      days.map(d => [
        h(
          'div',
          { class: 'line', id: 'on-' + d },
          h('h2', {}, day(d) + '花了 ' + costOn(d)),
          planned.includes(d) && h('button', { type: 'button', class: 'link', onclick: () => openDay(d) }, '行程')
        ),
        done.filter(e => e.date === d).map(e => row(e, ''))
      ]),
      sheetUrl(trip) &&
        h('a', { class: 'link center', href: sheetUrl(trip), target: '_blank', rel: 'noopener' }, '打開私人的試算表'),
      trip.solo &&
        !mineHere().length &&
        !buysHere().length &&
        !(data.plan || []).length &&
        h('button', { type: 'button', class: 'link danger', onclick: dropSolo }, sure ? '確定刪掉' : '刪掉這團')
    ),
    h(
      'footer',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'go half',
          disabled: busy,
          onclick: () => {
            quick = newRecord();
            solo('quick');
          }
        },
        '記一筆'
      )
    )
  ];
}

// ----- 記一筆：當下只要填金額 -----
function newRecord() {
  return {
    id: newId(),
    amount: '',
    currency: foreign(),
    out: foreign(),
    item: '',
    type: '',
    pay: PAYS[0],
    date: today(),
    auto: true,
    rate: 0,
    split: false,
    trip: trip.id,
    paid: '全部',
    mine: '',
    mineCurrency: '',
    changed: false,
    settled: false,
    share: data.names.slice(),
    flag: false,
    opened: null,
    stop: stopNow(),
    refund: false,
    store: '',
    tax: TAXES[0],
    low: '',
    fee: '',
    feeUnit: '%',
    customs: false
  };
}
const convertNow = r => (n, c) => byRate(n, c, r.pay);
function quickView() {
  const r = quick;
  followNow(r);
  const item = h('input', {
    id: 'item',
    class: 'text',
    maxlength: '40',
    autocomplete: 'off',
    placeholder: '可以之後再填',
    value: r.item
  });
  item.addEventListener('input', () => {
    r.item = item.value;
  });
  const mark = (text, key, on) =>
    h(
      'button',
      {
        type: 'button',
        class: 'chip name',
        style: 'min-height:56px',
        'aria-pressed': String(r[key]),
        onclick: () => {
          on(!r[key]);
          draw(true);
        }
      },
      text
    );
  return [
    h('header', {}, h('h1', {}, '記一筆'), backLink()),
    h(
      'section',
      { class: 'card' },
      amountBox(r, '金額', () => {}, convertNow(r))
    ),
    h(
      'main',
      {},
      errorBox(),
      h('div', { class: 'field' }, h('label', { for: 'item' }, '買了什麼'), item),
      stopField(r),
      h(
        'div',
        { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' },
        data.names.length > 0 &&
          mark('要分帳', 'split', v => {
            r.split = v;
          }),
        foreign() === YEN &&
          mark('要退稅', 'refund', v => {
            r.refund = v;
            r.type = v && !r.type && data.types.includes('購物') ? '購物' : r.type;
          })
      )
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
            error = !num(r.amount) ? '請先填金額。' : tooEarly(r) ? EARLY : '';
            if (error) {
              draw(true);
              return;
            }
            if (!r.split && r.share.length) r.share = [me];
            store1(r);
            renew();
            if (trail.length) leave();
            else solo('solo');
          }
        },
        '記下來'
      )
    )
  ];
}
function store1(r) {
  r.item = r.item.replace(/\s+/g, ' ').trim();
  r.rate = r.rate || data.rates[r.pay] || 0;
  delete r.kept;
  delete r.auto;
  put(r);
}

// 在團裡記一筆消費，但是只有自己分：不送到團裡，留在我的花費
function saveOwn(s) {
  error = !num(s.amount) ? '請先填金額。' : !s.date ? '請選哪一天。' : tooEarly(s) ? EARLY : '';
  if (error) {
    draw(true);
    document.querySelector('.error').scrollIntoView({ block: 'center' });
    return;
  }
  store1({ ...s, split: false });
  renew();
  spend = newSpend();
  solo('solo');
  notice = connected() ? '記好了。' : '記好了，只存在這支手機。';
  draw();
}

// ----- 修改 -----
// 打開一筆：自己記的就修改，別人記的就看那筆消費
function openEntry(e) {
  if (e.r) openEdit(e.r);
  else showOrder(e.o);
}
function openEdit(r) {
  edit = { ...JSON.parse(JSON.stringify(r)), changed: r.paid !== '全部' };
  if (me && !r.split) edit.share = [me];
  solo('edit');
}
const toggle = (text, on, change) =>
  h(
    'label',
    { class: 'switch' },
    h('b', {}, text),
    h('input', {
      type: 'checkbox',
      role: 'switch',
      checked: on,
      onchange: e => {
        change(e.target.checked);
        draw(true);
      }
    })
  );
const plain = (id, label, value, type, extra) => {
  const el = h('input', { id, class: 'text', maxlength: '40', autocomplete: 'off', value, ...extra });
  el.addEventListener('input', () => type(el.value));
  return h('div', { class: 'field' }, h('label', { for: id }, label), el);
};
// 會影響大家分攤的內容
const splitPart = r =>
  !r.split
    ? ''
    : JSON.stringify([
        num(r.amount),
        r.currency,
        r.item.trim(),
        r.type,
        r.pay,
        r.date,
        r.split,
        r.trip,
        r.paid,
        r.paid === '一部分' ? [num(r.mine), r.mineCurrency] : 0,
        r.share,
        r.flag,
        Boolean(r.settled)
      ]);
function refundFields(f, refresh, low, back) {
  const known = () => {
    const x = records.find(y => y.id !== f.id && y.store === f.store.trim() && y.fee);
    if (x && !f.fee) {
      f.fee = x.fee;
      f.feeUnit = x.feeUnit;
      draw(true);
    }
  }; // 同一家店用上次的手續費
  const fee = h('input', { id: 'fee', class: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: f.fee });
  fee.addEventListener('input', () => {
    f.fee = fee.value;
    refresh();
  });
  return [
    plain(
      'store',
      '店名',
      f.store,
      v => {
        f.store = v;
      },
      { list: 'stores', onchange: known }
    ),
    h(
      'datalist',
      { id: 'stores' },
      [...new Set(records.map(x => x.store).filter(Boolean))].map(value => h('option', { value }))
    ),
    chips(
      TAXES,
      f.tax,
      v => {
        f.tax = v;
      },
      3
    ),
    h('div', { class: 'small-amount fee' }, h('label', { for: 'low' }, '8% 的金額'), low),
    h(
      'div',
      { class: 'small-amount fee' },
      h('label', { for: 'fee' }, '手續費'),
      fee,
      h(
        'div',
        { class: 'coin light', role: 'group', 'aria-label': '手續費的單位' },
        ['%', YEN].map(u =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(f.feeUnit === u),
              onclick: () => {
                f.feeUnit = u;
                draw(true);
              }
            },
            u
          )
        )
      )
    ),
    h('div', { class: 'line' }, h('span', {}, '預計退'), back)
  ];
}
function editView() {
  const r = edit,
    old = records.find(x => x.id === r.id),
    others = myTrips().sort((x, y) => (x.id < y.id ? -1 : 1)),
    total = h('div', { class: 'total' }),
    buttons = h('div', { class: 'pair' });
  const changed = () => {
    r.split = data.names.length > 0 && !isPrivate(r, me);
    const same = !r.split || (r.opened && old && splitPart(old) === splitPart(r));
    const button = (text, cls, opening) =>
      h('button', { type: 'button', class: cls, disabled: busy, onclick: () => saveEdit(opening) }, text);
    buttons.replaceChildren(
      ...(same
        ? [button(busy ? '儲存中' : '記下來', 'go', false)]
        : [button('先存著', 'half back', false), button(busy ? '儲存中' : '開放分攤', 'go', true)])
    );
  };
  const labels = others.map((t, i) =>
    others.filter(x => x.title === t.title).length > 1 ? t.title + '（' + (i + 1) + '）' : t.title
  ); // 名稱一樣的團，加上順序分辨
  const form = expenseForm(r, {
    me,
    names: data.names,
    total,
    changed,
    more: [
      others.length > 1 &&
        field(
          '哪一團',
          chips(labels, labels[others.findIndex(t => t.id === r.trip)], v => changeTrip(r, others[labels.indexOf(v)]), 1, true)
        ),
      h(
        'button',
        {
          type: 'button',
          class: 'link danger',
          disabled: busy,
          onclick: () => {
            if (!sure) {
              sure = true;
              draw(true);
              return;
            }
            removeRecord(r.id);
          }
        },
        sure ? '確定刪掉' : '刪掉這筆'
      )
    ]
  });
  return [h('header', {}, h('h1', {}, '修改'), backLink()), form, h('footer', { class: 'edit' }, total, buttons)];
}
function changeTrip(r, t) {
  // 記錯團：整個畫面換到另一團，存了才算
  const alone = !me || onlyMe(r, me);
  trip = trips().find(x => x.id === t.id);
  data = stateOf(t);
  me = t.me || '';
  spend = null;
  trail.forEach(x => {
    if (x.view !== 'groups') x.view = 'solo';
  }); // 進來的那一頁是另一團的，改成回到這一團的我的花費
  if (t.solo) {
    saveTrip();
    history.replaceState(history.state, '', address());
    soloRates(t);
  } else choose(me);
  document.title = data.title;
  r.trip = t.id;
  r.rate = 0;
  r.kept = null;
  r.stop = stopOn(r);
  r.share = alone && me ? [me] : data.names.slice();
  if (!data.currencies.some(c => c.name === r.currency)) r.currency = foreign();
  if (!data.currencies.some(c => c.name === (r.mineCurrency || r.currency))) r.mineCurrency = '';
  if (!data.types.includes(r.type)) r.type = '';
  r.out = foreign();
}
// 從團裡拿回來，拿回來之後就不會分攤了
async function takeBack(r) {
  const x = r.opened,
    t = trips().find(v => v.id === x.trip),
    state = stateOf(t);
  if (!t) throw new Error('這支手機找不到那一團，請先加入。');
  const o = state && (state.orders || []).find(v => isMine(v, x));
  if (o) await callTrip(t, 'webRemoveOrder', newId(), { row: o.row, item: o.item, date: o.date, amount: o.amount }, t.me);
  else await callTrip(t, 'webUndoExpense', newId(), x.sent);
  r.opened = null;
  const saved = records.find(v => v.id === r.id);
  if (saved) put({ ...saved, opened: null });
}
// 只改在哪一站花的，不用重新分攤
async function moveStop(r) {
  const x = r.opened,
    t = trips().find(v => v.id === x.trip);
  if (t) await callTrip(t, 'webSetStop', newId(), { item: x.item, date: x.date, amount: x.amount }, r.stop || '', t.me);
}
// 放進團裡。amount 是大家要分的金額，已經收到退稅就先扣掉
async function putIn(r) {
  const t = tripOf(r),
    whole = num(r.amount),
    back = r.got ? (r.currency === YEN ? r.got : r.got * rateOf(r)) : 0,
    open = r.paid !== '全部' && !r.settled;
  const amount = open ? whole : whole - back;
  const sent = {
    amount,
    currency: r.currency,
    item: r.item,
    type: r.type,
    pay: r.pay,
    date: r.date,
    payer: open || r.settled ? '' : t.me,
    share: r.share,
    open,
    paid: r.paid === '一部分' ? { amount: num(r.mine), currency: r.mineCurrency || r.currency } : null,
    by: t.me,
    flag: r.flag,
    stop: r.stop || '',
    extra: {}
  };
  r.sendId = r.sendId || newId(); // 斷線重按也只會記一次
  put(r);
  const done = await callTrip(t, 'webSaveExpense', r.sendId, sent);
  if (!done.open && open) sent.payer = t.me; // 填一部分，但其實付滿了
  r.opened = { trip: t.id, item: r.item, date: r.date, amount, payer: sent.payer, open: done.open, sent };
  delete r.sendId;
  put(r);
}
function saveEdit(opening) {
  const r = edit,
    old = records.find(x => x.id === r.id);
  const need =
    opening &&
    [
      !r.item.trim() && '請填買了什麼。',
      !r.type && '請選類別。',
      !r.settled && paidByMe(r) > num(r.amount) * 1.001 && '你付的錢超過總金額了。',
      !r.share.length && '請選誰要一起分。'
    ].find(Boolean);
  error = !num(r.amount) ? '請先填金額。' : !r.date ? '請選哪一天。' : tooEarly(r) ? EARLY : need || '';
  if (error) {
    draw(true);
    document.querySelector('.error').scrollIntoView({ block: 'center' });
    return;
  }
  renew();
  if (!r.refund) {
    r.customs = false;
    delete r.got;
  }
  send(async () => {
    if (old.opened && splitPart(old) !== splitPart(r)) {
      delete r.sendId;
      await takeBack(r);
    }
    store1(r);
    if (opening) await putIn(r);
    else if (r.opened && (old.stop || '') !== (r.stop || '')) await moveStop(r);
    leave('edit');
    notice = opening ? '已經開放分攤。' : '';
  });
}
function forget(id) {
  // 只刪手機和試算表裡的，不動團裡的
  if (!records.some(x => x.id === id)) return;
  records = records.filter(x => x.id !== id);
  saveRecords();
  link.removed = (link.removed || []).concat(id);
  saveLink();
}
function removeRecord(id) {
  send(async () => {
    const r = records.find(x => x.id === id);
    if (r.opened) await takeBack(r);
    forget(id);
    leave('edit');
  });
}

// ----- 退稅 -----
function refundView() {
  const list = shops(),
    waiting = list.filter(s => s.state === '等海關確認'),
    open = list.filter(s => !['未達門檻', '已收到'].includes(s.state));
  const n = x => x.toLocaleString('en-US') + ' ' + YEN;
  const change = (s, work) => {
    s.list.forEach(r => {
      work(r);
      put(r);
    });
    draw(true);
  };
  const card = s =>
    h(
      'section',
      { class: 'box' },
      h(
        'div',
        { class: 'line' },
        h('b', {}, s.store),
        h('span', { class: 'tag' + (s.state === '已收到' || s.state === '海關已確認' ? ' calm' : '') }, s.state)
      ),
      h(
        'div',
        { class: 'line' },
        h('span', { class: 'muted' }, s.date.slice(5).split('-').map(Number).join('/') + '，買了 ' + n(s.paid)),
        h(
          'b',
          { class: 'amount' },
          s.left > 0 ? '未稅還差 ' + n(Math.ceil(s.left)) : (s.state === '已收到' ? '收到 ' : '退 ') + n(s.back)
        )
      ),
      s.state === '海關已確認' &&
        (got && got.key === s.key
          ? [
              h('div', { class: 'small-amount' }, gotInput(), YEN),
              h(
                'button',
                { type: 'button', class: 'small solid-go', disabled: busy, onclick: () => receive(s) },
                busy ? '儲存中' : '記下來'
              )
            ]
          : h(
              'div',
              { class: 'pair' },
              h(
                'button',
                {
                  type: 'button',
                  class: 'small',
                  onclick: () => {
                    got = { key: s.key, amount: s.back.toLocaleString('en-US') };
                    draw(true);
                  }
                },
                '收到退稅'
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'link',
                  onclick: () =>
                    change(s, r => {
                      r.customs = false;
                    })
                },
                '還沒確認'
              )
            )),
      s.state === '已收到' &&
        h(
          'button',
          {
            type: 'button',
            class: 'link',
            disabled: busy,
            onclick: () =>
              send(async () => {
                s.list.forEach(r => {
                  delete r.got;
                  put(r);
                });
                await regroup(s.list);
              })
          },
          '還沒收到'
        )
    );
  return [
    h('header', {}, h('h1', {}, '退稅'), backLink()),
    h(
      'section',
      { class: 'card keep' },
      h('p', { class: 'soft' }, '預計退稅'),
      h('p', { class: 'big' }, open.reduce((t, s) => t + s.back, 0).toLocaleString('en-US'), h('small', {}, ' ' + YEN)),
      waiting.length > 0 &&
        h(
          'button',
          {
            type: 'button',
            class: 'white',
            onclick: () => {
              waiting.forEach(s =>
                s.list.forEach(r => {
                  r.customs = true;
                  put(r);
                })
              );
              draw(true);
            }
          },
          '海關確認了'
        )
    ),
    h('main', {}, errorBox(), list.map(card))
  ];
}
function gotInput() {
  const el = h('input', {
    class: 'text',
    'aria-label': '收到多少',
    inputmode: 'decimal',
    autocomplete: 'off',
    value: got.amount
  });
  el.addEventListener('input', () => {
    got.amount = el.value;
  });
  return el;
}
function receive(s) {
  // 照每一筆預計的金額分配實際收到的錢
  const all = num(got.amount),
    sum = s.list.reduce((t, r) => t + refundOf(r), 0);
  let left = all;
  s.list.forEach((r, i) => {
    r.got = i === s.list.length - 1 ? left : Math.round(sum ? (all * refundOf(r)) / sum : 0);
    left -= r.got;
    put(r);
  });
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
