// 行程：每天經過的每一個點，包含車站，照順序一個一個列出來。
// 行程是大家共用的，由那趟旅行的試算表提供（data.plan）。自己加的行程只有自己看得到，存在這支手機並同步到自己的試算表。
// 這裡不用填金額：每一筆消費會記是在哪一站花的（stop），那一站就會出現花了多少。還沒花的只有代購有，是代購的預期小計。
// 自己加的一個行程是 { id, trip, date, time, name, at }
let plans = parsed('split_plans', []).filter(p => p.own !== false), dayAt = '', stopAt = null;
const plansHere = () => plans.filter(p => p.trip === trip.id);
const savePlans = () => store.set('split_plans', JSON.stringify(plans));
function putPlan(p) { p.at = Date.now(); plans = plans.filter(x => x.id !== p.id).concat(p); savePlans(); }
function dropPlan(id) { plans = plans.filter(x => x.id !== id); savePlans(); link.removed = (link.removed || []).concat(id); saveLink(); if (data.plan && trip.solo) keepPlan(trip, data.plan.map(d => ({ ...d, steps: d.steps.filter(s => s.id !== id) })).filter(d => d.steps.length)); }

// 換成當地的錢。沒有匯率就回傳 0
const local = (n, currency, rate) => (currency === foreign() ? n : (rate || data.rates['現金']) ? n / (rate || data.rates['現金']) : 0);
const localMoney = n => money(n, foreign());
const costOf = e => { const m = both(e.share === null ? e.paid : e.share, e.currency, e.rate, e.out); return (e.out === foreign() ? m.out : m.home === null ? 0 : local(m.home, home())) || 0; };
const costOn = date => entries().filter(e => e.date === date).reduce((t, e) => t + costOf(e), 0);

function allDays() {
  const list = (data.plan || []).map(d => d.date).concat(plansHere().map(p => p.date), itemsHere().map(b => b.date).filter(Boolean));
  if (!list.length || trip.solo) list.push(...entries().map(e => e.date), today());
  return [...new Set(list)].sort();
}
// 大家的行程。同一天經過兩次的地方，key 後面加（第 2 次），記消費時才分得出來
function stepsOf(date) {
  const seen = {}, shared = (data.plan || []).find(d => d.date === date) || {};
  return (shared.steps || []).map((s, i, all) => { const label = s.label || s.name, n = seen[label] = (seen[label] || 0) + 1; return { ...s, label, next: (all[i + 1] || {}).name, key: label + (n > 1 ? '（第 ' + n + ' 次）' : '') }; });
}
// 這天的每一個點：大家的，加上自己加的，照時間排
function pointsOf(date) {
  const list = stepsOf(date);
  const there = (data.plan || []).flatMap(d => d.steps.map(s => s.id)); // 已經寫進試算表的，以試算表為準
  plansHere().filter(p => p.date === date && !there.includes(p.id) && !list.some(s => s.key === p.name)).forEach(p => {
    const at = p.time ? list.findIndex(s => s.time > p.time) : -1;
    list.splice(at < 0 ? list.length : at, 0, { time: p.time || '', label: p.name, key: p.name, name: p.name, kind: 'stop', own: true, id: p.id });
  });
  return list;
}
const usedAt = (date, key) => entries().filter(e => e.date === date && e.stop === key);
const buysAt = (date, key) => itemsHere().filter(b => b.date === date && b.stop === key);
// 現在應該在哪一站：今天的行程裡，時間已經到了的最後一個點
function stopNow() {
  const passed = pointsOf(today()).filter(p => p.time && toMin(p.time) <= nowMin());
  return passed.length ? passed[passed.length - 1].key : '';
}
// 選哪一站的選單，記消費和代購共用
function stopSelect(form, id) {
  const list = form.date ? pointsOf(form.date) : [], lost = form.stop && !list.some(p => p.key === form.stop);
  const el = h('select', { id, class: 'text', disabled: !list.length && !lost, onchange: e => { form.stop = e.target.value; } },
    h('option', { value: '' }, list.length ? '不在行程裡' : '這天沒有行程'), lost && h('option', { value: form.stop }, form.stop), list.map(p => h('option', { value: p.key }, [p.time, p.key].filter(Boolean).join(' '))));
  el.value = form.stop || '';
  return el;
}
const stopField = form => h('div', { class: 'field' }, h('label', { for: 'stop' }, '在哪一站花的'), stopSelect(form, 'stop'));

const long = n => (n < 60 ? n + ' 分鐘' : Math.floor(n / 60) + ' 小時' + (n % 60 ? ' ' + n % 60 + ' 分鐘' : ''));
// 一個點要寫的每一行：備註、待多久、怎麼去下一站
function pointLines(p, t) {
  const minutes = p.min || p.min === 0 ? ' ' + long(p.min) : '', ride = p.to && t && t.ride;
  return [p.note, p.rain && '雨天：' + p.rain, p.stay > 0 && '待 ' + long(Math.round(p.stay * 60)),
    p.way === '還沒決定' ? '怎麼去下一站還沒決定' : ride && ride.none ? p.way + '到' + p.to + '，這個時間已經沒有車了'
      : ride ? p.way + ' ' + long(ride.arr - ride.dep) + '，' + toClock(ride.dep) + ' 開，' + toClock(ride.arr) + ' 到' + p.to + (ride.type && !(p.note || '').includes(ride.type) ? '（' + ride.type + '）' : '')
        : p.way && p.way + minutes + (p.next ? '到' + p.next : ''),
    ride && !ride.none && ride.later.length > 0 && '下一班 ' + ride.later.map(toClock).join('、')].filter(Boolean);
}

function dayView() {
  const days = allDays();
  if (!days.includes(dayAt)) dayAt = days.includes(today()) ? today() : days[0];
  const points = pointsOf(dayAt), steps = points.filter(p => !p.own), marks = marksOf(dayAt), live = dayAt === today(), times = pace(dayAt, steps, marks, live && following === dayAt ? nowMin() : null);
  const buys = itemsHere().filter(b => b.date === dayAt), loose = buys.filter(b => !points.some(p => p.key === b.stop)), wait = buys.filter(toBuy), at = dayAt;
  const strip = h('div', { class: 'days' }, days.map(d => { const [y, m, n] = d.split('-').map(Number);
    return h('button', { type: 'button', 'aria-pressed': String(d === dayAt), 'aria-label': m + '月' + n + '日', onclick: () => { dayAt = d; draw(); } }, h('b', {}, days.length > 1 && days.some(x => x.slice(0, 7) !== d.slice(0, 7)) ? m + '/' + n : n), h('span', {}, '日一二三四五六'[new Date(y, m - 1, n).getDay()])); }));
  const buy = b => h('button', { type: 'button', class: 'errand', ...pressBuy(b) }, thumb(b), h('span', {}, '幫' + b.who + '買' + b.name + howMany(b) + (wishText(b) ? '，' + wishText(b) : '')),
    h('b', { class: 'amount' }, b.none ? '都沒有賣' : num(b.real) ? '花了 ' + localMoney(itemCost(b)) : num(b.amount) ? '預期 ' + localMoney(itemCost(b)) : '還沒填金額'));
  const point = p => {
    const t = times[steps.indexOf(p)], late = t && t.at !== null && t.plan !== null && t.at > t.plan && !marks[p.key], used = usedAt(dayAt, p.key);
    const check = () => {
      mark(dayAt, p.key, marks[p.key] ? '' : live ? toClock(nowMin()) : t && t.leave !== null ? toClock(t.leave) : p.time || '00:00');
      draw(true);
    };
    // 打勾是左邊自己的一塊，右邊的卡片整張點了都是打開那一站
    return h('div', { class: 'step' },
      h('button', { type: 'button', role: 'checkbox', class: 'tick-box', 'aria-label': p.key + '完成了', 'aria-checked': String(Boolean(marks[p.key])), onclick: check }, h('span', { class: 'tick', 'aria-hidden': 'true' })),
      h('section', { class: 'box point' + (marks[p.key] ? ' past' : ''), onclick: e => { if (!e.target.closest('button')) openStop(p); } }, h('button', { type: 'button', class: 'about', onclick: () => openStop(p) },
        h('b', {}, late ? [h('s', {}, p.time), ' ', h('span', { class: 'late' }, toClock(t.at))] : p.time || '時間還沒決定'), h('b', {}, p.label),
        pointLines(p, t).map(x => h('span', {}, x)), used.length > 0 && h('span', { class: 'tag calm' }, '花了 ' + localMoney(used.reduce((n, e) => n + costOf(e), 0)))),
        buysAt(dayAt, p.key).map(buy)));
  };
  return [tripHead('day'), strip,
    h('div', { class: 'sums' }, h('button', { type: 'button', class: 'small', onclick: () => openCosts(at) }, '這天花了 ' + localMoney(costOn(dayAt))),
      buys.length > 0 && h('button', { type: 'button', class: 'small', onclick: () => solo('buy') }, wait.length ? '代購預期 ' + localMoney(wait.reduce((n, b) => n + itemCost(b), 0)) : '代購都買了')),
    h('main', { class: 'tight' }, errorBox(), !points.length && h('p', { class: 'note' }, '這天還沒有行程。'), planLink(), lateBox(steps, marks, times, live), points.map(point),
      loose.length > 0 && [h('h2', {}, '還沒決定在哪裡買'), loose.map(buy)],
      h('button', { type: 'button', class: 'link', onclick: () => openStop(null) }, '加一個行程')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => spendAt(live ? stopNow() : '') }, '記一筆'))];
}
// 只有自己的團，行程寫在自己的試算表裡，可以直接打開來填
function planLink() {
  const url = trip.solo && sheetUrl(trip, ':plan');
  return url && h('a', { class: 'small', href: url, target: '_blank', rel: 'noopener' }, '在試算表填行程');
}
// 過了該離開的時間還沒打勾，就問要不要重新排。車站不問，坐車的時候不用一直打勾
function lateBox(steps, marks, times, live) {
  if (!live) return null;
  const last = steps.reduce((n, s, i) => (marks[s.key] ? i : n), -1), i = steps.findIndex((s, k) => k > last && s.kind !== 'via' && !s.end);
  const moved = times[times.length - 1], over = moved && moved.at !== null && moved.plan !== null ? moved.at - moved.plan : 0;
  const small = (text, cls, onclick) => h('button', { type: 'button', class: cls, onclick: () => { onclick(); draw(true); } }, text);
  if (following === dayAt) return h('section', { class: 'box' }, h('p', {}, '已經照現在的時間重新排' + (over > 0 ? '，最後會晚 ' + long(over) + '到' + steps[steps.length - 1].label : '，最後還是可以準時') + '。'), small('看原本的時間', 'link', () => { following = ''; }));
  const plain = pace(dayAt, steps, marks, null)[i], late = plain && plain.leave !== null ? nowMin() - plain.leave : 0;
  if (late < 5) return null;
  return h('section', { class: 'box ask' }, h('p', {}, h('b', {}, steps[i].label), '還沒打勾，比預定晚了 ' + long(late) + '。'),
    h('div', { class: 'pair' }, small('早就完成了', 'small', () => mark(dayAt, steps[i].key, toClock(plain.leave))), small('照現在重新排', 'small solid', () => { following = dayAt; })));
}
function spendAt(stop) { quick = { ...newRecord(), date: dayAt, stop }; solo('quick'); }
function openCosts(date) { solo('solo'); const el = document.getElementById('on-' + date); if (el) el.scrollIntoView(); }
function openDay(date) { dayAt = date; toTab('day'); }

// ----- 這一站：怎麼走、在這裡花的、要幫別人買的 -----
function openStop(p) {
  stopAt = p ? { date: dayAt, key: p.key } : { fresh: true, id: newId(), date: dayAt, time: '', name: '' };
  solo('stop');
}
function stopView() {
  const f = stopAt;
  if (f.fresh) return newStopView(f);
  const p = pointsOf(f.date).find(x => x.key === f.key);
  if (!p) return [h('header', {}, h('h1', { class: 'title' }, f.key), backLink()), h('main', {}, h('p', { class: 'note' }, '行程已經改過，找不到這一站了。'))];
  const steps = stepsOf(f.date), t = p.own ? null : pace(f.date, steps, marksOf(f.date), f.date === today() && following === f.date ? nowMin() : null)[steps.findIndex(s => s.key === p.key)];
  const used = usedAt(f.date, p.key), buys = buysAt(f.date, p.key), lines = pointLines(p, t);
  const row = (name, sub, right, press, shot) => h('button', { type: 'button', class: 'row done-order', ...(typeof press === 'function' ? { onclick: press } : press) }, shot, h('span', {}, h('b', {}, name), h('span', { class: 'muted' }, sub)), h('b', { class: 'amount' }, right));
  const map = p.map || (p.own ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.label) : '');
  const out = (text, href) => href && h('a', { class: 'small', href, target: '_blank', rel: 'noopener' }, text);
  return [h('header', {}, h('h1', { class: 'title' }, p.label), backLink()),
    h('main', {}, errorBox(), h('section', { class: 'box' }, h('b', {}, day(f.date) + ' ' + (p.time || '時間還沒決定')), lines.map(x => h('p', {}, x)),
      (map || p.info) && h('div', { class: 'pair' }, out('地圖', map), out('查班次', p.info))),
      used.length > 0 && field('在這裡花的', used.map(e => row(e.item || '還沒填名稱', e.split ? '總共 ' + money(e.amount, e.currency) : e.pay, localMoney(costOf(e)), () => openEntry(e)))),
      buys.length > 0 && field('要幫別人買的' + holdHint(buys), buys.map(b => [row(b.name + howMany(b), [b.who, wishText(b)].filter(Boolean).join('，'), b.none ? '都沒有賣' : (num(b.real) ? '花了 ' : '預期 ') + localMoney(itemCost(b)), pressBuy(b), thumb(b)), ...otherWishes(b)])),
      (p.own || p.id) && h('button', { type: 'button', class: 'link danger', onclick: () => { if (!sure) { sure = true; draw(true); return; } dropPlan(p.id); leave(); } }, sure ? '確定刪掉' : '刪掉這個行程')),
    h('footer', {}, h('button', { type: 'button', class: 'half back', onclick: () => openBuy(null, p.key) }, '加一樣代購'), h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => spendAt(p.key) }, '記一筆'))];
}
function newStopView(f) {
  return [h('header', {}, h('h1', {}, '加一個行程'), backLink()),
    h('main', {}, errorBox(), plain('where', '去哪裡', f.name, v => { f.name = v; }),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, dateField(f), plain('time', '幾點（選填）', f.time, v => { f.time = v; }, { type: 'time' }))),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      const name = f.name.replace(/\s+/g, ' ').trim();
      error = !name ? '請填去哪裡。' : !f.date ? '請選哪一天。' : pointsOf(f.date).some(s => s.key === name) ? '這天已經有「' + name + '」了。' : '';
      if (error) { draw(true); return; }
      putPlan({ id: f.id, trip: trip.id, date: f.date, time: f.time, name });
      dayAt = f.date;
      renew(); leave();
    } }, '記下來'))];
}

const PLAN_PAGE = {
  key: 'plan', title: '自己加的行程', headers: () => ['日期', '時間', '去哪裡'],
  lines: () => plansHere().map(p => ({ id: p.id, cells: { 日期: p.date, 時間: p.time || '', 去哪裡: p.name, [GOOGLE.BACKUP]: JSON.stringify(p) } })),
  bring: (found, t) => { plans = newer(plans, found.filter(p => p.own !== false), t); savePlans(); }
};

// 「只有我」的團：行程就寫在自己的試算表，欄位跟一起的團的「分帳行程」一樣。在試算表填的、改的、刪的，每次同步都會讀回來
const SHEET_PLAN_PAGE = {
  ...PLAN_PAGE, title: '行程', open: true, headers: () => ['日期', '時間', '地點', '待幾小時', '怎麼去下一站', '要幾分鐘', '備註', '雨天備案', '地圖', '查班次'],
  lines: () => plansHere().map(p => ({ id: p.id, cells: { 日期: p.date, 時間: p.time || '', 地點: p.name, [GOOGLE.BACKUP]: JSON.stringify(p) } })),
  read: (t, names, rows, before) => {
    const days = {}, ids = [];
    rows.forEach(r => {
      const at = n => { const v = r[names.indexOf(n)]; return v === undefined || v === null ? '' : v; }, text = n => String(at(n)).trim();
      const id = text(GOOGLE.ID), date = sheetDate(at('日期')), label = text('地點');
      if (id) ids.push(id);
      if (!date || !label || (link.removed || []).includes(id)) return;
      const list = days[date] = days[date] || [], time = sheetTime(at('時間'));
      const station = /^(.+) \([^)]*[站場]\)$/.exec(label), step = { time, label, name: station ? station[1] : label, kind: station ? 'via' : 'stop', ...(/休息/.test(label) && { rest: true }), stay: Number(at('待幾小時')) || 0, way: text('怎麼去下一站'), min: at('要幾分鐘') === '' ? null : Number(at('要幾分鐘')) || 0,
        note: text('備註'), rain: text('雨天備案'), map: text('地圖'), info: text('查班次'), ...(id && { id }) };
      const later = id && time ? list.findIndex(s => s.time > time) : -1; // 用手機加的會寫在最下面，照時間插進去
      list.splice(later < 0 ? list.length : later, 0, step);
    });
    plans = plans.filter(p => p.trip !== t.id || ids.includes(p.id) || !before.includes(p.id)); savePlans(); // 在試算表刪掉的
    keepPlan(t, Object.keys(days).sort().map(date => ({ date, steps: days[date] })));
  }
};
function keepPlan(t, plan) {
  store.set('split_state_' + t.id, JSON.stringify({ ...stateOf(t), plan }));
  if (trip && trip.id === t.id) data.plan = plan;
}
// 試算表的日期是從 1899/12/30 開始算的天數，時間是一天的幾分之幾。也可能是文字
function sheetDate(v) {
  if (typeof v === 'number') return new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(v).trim());
  return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '';
}
function sheetTime(v) {
  if (typeof v === 'number') return toClock(Math.round(v % 1 * 1440));
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v).trim());
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}
