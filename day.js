// 每天：這天要去哪裡、預計花多少、已經花多少、要幫誰買什麼。
// 行程是大家共用的，由那趟旅行的試算表提供（data.plan）。預期花費和自己加的行程只有自己看得到，存在這支手機並同步到自己的試算表。
// 一筆是 { id, trip, date, time, name, amount, currency, own, at }，用日期和名稱對到行程；own 是自己加的行程。
const FARE = '車票';
let plans = parsed('split_plans', []), dayAt = '', stopAt = null;
const plansHere = () => plans.filter(p => p.trip === trip.id);
const savePlans = () => store.set('split_plans', JSON.stringify(plans));
const planOf = (date, name) => plansHere().find(p => p.date === date && p.name === name);
function putPlan(p) { p.at = Date.now(); plans = plans.filter(x => x.id !== p.id).concat(p); savePlans(); }
function dropPlan(id) { plans = plans.filter(x => x.id !== id); savePlans(); link.removed = (link.removed || []).concat(id); saveLink(); }

// 換成當地的錢。沒有匯率就回傳 0
const local = (n, currency, rate) => (currency === foreign() ? n : (rate || data.rates['現金']) ? n / (rate || data.rates['現金']) : 0);
const localMoney = n => money(n, foreign());

function allDays() {
  const list = (data.plan || []).map(d => d.date).concat(plansHere().map(p => p.date), itemsHere().map(b => b.date).filter(Boolean));
  if (!list.length || trip.solo) list.push(...entries().map(e => e.date), today());
  return [...new Set(list)].sort();
}
// 大家的行程，包含路過的車站。同一天去兩次的地方，第二次在後面加（2）
function stepsOf(date) {
  const seen = {}, shared = (data.plan || []).find(d => d.date === date) || {};
  return (shared.steps || []).map(s => { if (s.kind === 'via') return s; seen[s.name] = (seen[s.name] || 0) + 1; return seen[s.name] > 1 ? { ...s, name: s.name + '（' + seen[s.name] + '）' } : s; });
}
// 這天的行程：大家的，加上自己加的，照時間排。還沒決定時間的維持原本的順序
function stopsOf(date) {
  const shared = (data.plan || []).find(d => d.date === date) || { fare: 0 }, list = stepsOf(date).filter(s => s.kind !== 'via').map(s => ({ ...s }));
  if (shared.fare) list.push({ time: '', name: FARE, fare: shared.fare });
  plansHere().filter(p => p.date === date && !list.some(s => s.name === p.name)).forEach(p => {
    const at = p.time ? list.findIndex(s => s.time > p.time) : -1;
    list.splice(at < 0 ? list.length : at, 0, { time: p.time || '', name: p.name, own: true });
  });
  return list.map(s => {
    const p = planOf(date, s.name), used = entries().filter(e => e.r && e.r.stop === s.name && e.date === date);
    return { ...s, expected: p && num(p.amount) ? local(num(p.amount), p.currency) : s.fare || 0, used, cost: used.reduce((t, e) => t + costOf(e), 0), buys: itemsHere().filter(b => b.date === date && b.stop === s.name) };
  });
}
const costOf = e => { const m = both(e.share === null ? e.paid : e.share, e.currency, e.rate, e.out); return (e.out === foreign() ? m.out : m.home === null ? 0 : local(m.home, home())) || 0; };

function dayView() {
  const days = allDays();
  if (!days.includes(dayAt)) dayAt = days.includes(today()) ? today() : days[0];
  const stops = stopsOf(dayAt), spentNow = entries().filter(e => e.date === dayAt).reduce((t, e) => t + costOf(e), 0);
  const expected = stops.reduce((t, s) => t + s.expected, 0), empty = stops.filter(s => s.kind !== 'home' && !s.expected && !s.used.length && !s.buys.length).length;
  const buys = itemsHere().filter(b => b.date === dayAt), loose = buys.filter(b => !stops.some(s => s.name === b.stop));
  const strip = h('div', { class: 'days' }, days.map(d => { const [y, m, n] = d.split('-').map(Number);
    return h('button', { type: 'button', 'aria-pressed': String(d === dayAt), 'aria-label': m + '月' + n + '日', onclick: () => { dayAt = d; draw(true); } }, h('b', {}, days.length > 1 && days.some(x => x.slice(0, 7) !== d.slice(0, 7)) ? m + '/' + n : n), h('span', {}, '日一二三四五六'[new Date(y, m - 1, n).getDay()])); }));
  const buy = b => h('button', { type: 'button', class: 'errand', onclick: () => openBuy(b) }, h('span', {}, h('span', { class: 'muted' }, '幫' + b.who + '買' + (b.qty ? ' ' + b.qty : '')), h('b', {}, b.name)),
    h('span', { class: 'amount' }, num(b.real) ? '花了 ' + localMoney(itemCost(b)) : num(b.amount) ? '預期 ' + localMoney(itemCost(b)) : '還沒填金額'));
  const steps = stepsOf(dayAt), marks = marksOf(dayAt), live = dayAt === today(), times = pace(dayAt, steps, marks, live && following === dayAt ? nowMin() : null);
  const timeOf = s => times[steps.findIndex(x => x.kind !== 'via' && x.name === s.name)];
  const tick = s => s.name !== FARE && h('button', { type: 'button', role: 'checkbox', class: 'tick', 'aria-label': s.name + '完成了', 'aria-checked': String(Boolean(marks[s.name])), onclick: () => {
    const t = timeOf(s);
    mark(dayAt, s.name, marks[s.name] ? '' : live ? toClock(nowMin()) : t && t.leave !== null ? toClock(t.leave) : s.time || '00:00');
    draw(true);
  } });
  const clock = s => { const t = timeOf(s); return t && t.at !== null && t.plan !== null && t.at > t.plan && !marks[s.name] ? h('span', { class: 'muted moved' }, h('s', {}, s.time), h('b', {}, toClock(t.at))) : h('span', { class: 'muted' }, s.time); };
  const line = s => h('section', { class: 'box stop' + (marks[s.name] ? ' past' : '') }, h('div', { class: 'line' }, tick(s), h(s.kind === 'home' ? 'div' : 'button', { type: s.kind === 'home' ? null : 'button', class: 'line', onclick: () => s.kind !== 'home' && openStop(s) },
    h('span', { class: 'at' }, clock(s), h('b', {}, s.name)),
    s.used.length ? h('span', { class: 'tag calm' }, '花了 ' + localMoney(s.cost)) : s.expected ? h('span', { class: 'amount' }, '預期 ' + localMoney(s.expected)) : s.buys.length || s.kind === 'home' ? null : h('span', { class: 'fill' }, '填預期花費'))), s.buys.map(buy));
  // 兩個行程中間要搭的車
  const rides = s => { const from = steps.findIndex(x => x.kind !== 'via' && x.name === s.name), end = steps.findIndex((x, i) => i > from && x.kind !== 'via');
    return from < 0 || marks[(steps[end] || {}).name] ? [] : times.slice(from, end < 0 ? undefined : end).map((t, i) => rideLine(steps[from + i], t)).filter(Boolean); };
  return [tripHead('day'), strip,
    h('section', { class: 'card' }, h('p', {}, '這天我預計花'), h('p', { class: 'big' }, fmt(expected, foreign()), h('small', {}, unit(foreign()))),
      h('p', { class: 'soft' }, ['已經花了 ' + localMoney(spentNow), empty && empty + ' 個行程還沒填'].filter(Boolean).join('，')),
      buys.length > 0 && h('div', { class: 'line also' }, h('span', {}, '另外要幫別人買'), h('b', {}, localMoney(buys.reduce((t, b) => t + itemCost(b), 0))))),
    h('main', { class: 'tight' }, errorBox(), !stops.length && h('p', { class: 'note' }, '這天還沒有行程。'), lateBox(steps, marks, times, live), stops.map(s => [line(s), rides(s)]),
      loose.length > 0 && h('section', { class: 'box stop' }, loose.map(buy)),
      h('button', { type: 'button', class: 'link', onclick: () => openStop({ time: '', name: '', own: true, fresh: true }) }, '加一個行程')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => spendAt('') }, '記一筆'))];
}
function rideLine(step, t) {
  if (!t.ride) return null;
  if (t.ride.none) return h('p', { class: 'ride' }, h('b', {}, step.name + ' 到 ' + step.to), h('span', {}, '這個時間已經沒有車了'));
  return h('p', { class: 'ride' }, h('b', {}, toClock(t.ride.dep) + ' ' + step.name + '，' + toClock(t.ride.arr) + ' 到 ' + step.to),
    h('span', {}, [[step.line, t.ride.type && !(step.line || '').includes(t.ride.type) && t.ride.type].filter(Boolean).join(' '), t.ride.later.length && '下一班 ' + t.ride.later.map(toClock).join('、')].filter(Boolean).join('，')));
}
// 過了該離開的時間還沒打勾，就問要不要重新排
function lateBox(steps, marks, times, live) {
  if (!live) return null;
  const last = steps.reduce((n, s, i) => (marks[s.name] && s.kind !== 'via' ? i : n), -1), i = steps.findIndex((s, k) => k > last && s.kind !== 'via' && !s.end);
  const moved = times[times.length - 1], over = moved && moved.at !== null && moved.plan !== null ? moved.at - moved.plan : 0;
  const small = (text, cls, onclick) => h('button', { type: 'button', class: cls, onclick: () => { onclick(); draw(true); } }, text);
  if (following === dayAt) return h('section', { class: 'box' }, h('p', {}, '已經照現在的時間重新排' + (over > 0 ? '，最後會晚 ' + over + ' 分鐘回到' + steps[steps.length - 1].name : '，最後還是可以準時') + '。'), small('看原本的時間', 'link', () => { following = ''; }));
  const plain = pace(dayAt, steps, marks, null)[i], late = plain && plain.leave !== null ? nowMin() - plain.leave : 0;
  if (late < 5) return null;
  const long = late < 60 ? late + ' 分鐘' : Math.floor(late / 60) + ' 小時' + (late % 60 ? ' ' + late % 60 + ' 分鐘' : '');
  return h('section', { class: 'box ask' }, h('p', {}, h('b', {}, steps[i].name), '還沒打勾，比預定晚了 ' + long + '。'),
    h('div', { class: 'pair' }, small('早就完成了', 'small', () => mark(dayAt, steps[i].name, toClock(plain.leave))), small('照現在重新排', 'small solid', () => { following = dayAt; })));
}
function spendAt(stop) { quick = { ...newRecord(), date: dayAt, stop, fromDay: true }; solo('quick'); }

// ----- 一個行程：預期花費、在這裡花的、要幫別人買的 -----
function openStop(s) {
  const p = s.fresh ? null : planOf(dayAt, s.name);
  stopAt = { id: p ? p.id : newId(), date: dayAt, time: p && p.own ? p.time : s.time, name: s.name, own: Boolean(s.own), fresh: Boolean(s.fresh), old: Boolean(p),
    amount: p ? p.amount : s.fare ? fmt(s.fare, foreign()) : '', currency: p ? p.currency : foreign() };
  solo('stop');
}
function stopView() {
  const f = stopAt, now = f.fresh ? null : stopsOf(f.date).find(s => s.name === f.name);
  const back = h('button', { type: 'button', class: 'link', onclick: () => solo('day') }, day(f.date));
  const row = (cls, name, sub, right, onclick) => h('button', { type: 'button', class: 'row done-order ' + cls, onclick }, h('span', {}, h('b', {}, name), h('span', { class: 'muted' }, sub)), h('b', { class: 'amount' }, right));
  return [h('header', {}, h('h1', { class: 'title' }, f.fresh ? '加一個行程' : f.name), h('div', { class: 'links' }, back)),
    h('section', { class: 'card' }, h('p', {}, '預期花費'), amountBox(f, '預期花費', () => {}, (n, c) => byRate(n, c, PAYS[0]))),
    h('main', {}, errorBox(),
      f.fresh && plain('stop', '去哪裡', f.name, v => { f.name = v; }, { placeholder: '例如：海遊館' }),
      f.fresh && h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, dateField(f), plain('time', '幾點（選填）', f.time, v => { f.time = v; }, { type: 'time' })),
      now && now.used.length > 0 && field('在這裡花的', now.used.map(e => row('', e.item || '還沒填名稱', e.split ? '總共 ' + money(e.amount, e.currency) : e.pay, localMoney(costOf(e)), () => openEdit(e.r)))),
      now && now.buys.length > 0 && field('要幫別人買的', now.buys.map(b => row('', b.name, b.who + (b.qty ? '，' + b.qty : ''), localMoney(itemCost(b)), () => openBuy(b)))),
      now && h('div', { class: 'pair' }, h('button', { type: 'button', class: 'small', onclick: () => spendAt(f.name) }, '在這裡記一筆'), h('button', { type: 'button', class: 'small', onclick: () => openBuy(null, f.name) }, '加一樣代購')),
      f.own && f.old && h('button', { type: 'button', class: 'link danger', onclick: () => { if (!sure) { sure = true; draw(true); return; } dropPlan(f.id); solo('day'); } }, sure ? '確定刪掉' : '刪掉這個行程')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => {
      const name = f.name.replace(/\s+/g, ' ').trim();
      error = !name ? '請填去哪裡。' : !f.date ? '請選哪一天。' : f.fresh && stopsOf(f.date).some(s => s.name === name) ? '這天已經有「' + name + '」了。' : '';
      if (error) { draw(true); return; }
      if (f.own || num(f.amount)) putPlan({ id: f.id, trip: trip.id, date: f.date, time: f.time, name, amount: f.amount, currency: f.currency, own: f.own });
      else if (f.old) dropPlan(f.id);
      dayAt = f.date;
      renew(); solo('day');
    } }, '記下來'))];
}

const PLAN_PAGE = {
  key: 'plan', title: '預期花費', headers: () => ['日期', '時間', '去哪裡', '預期花費', '幣別'],
  lines: () => plansHere().map(p => ({ id: p.id, cells: { 日期: p.date, 時間: p.time || '', 去哪裡: p.name, 預期花費: num(p.amount) || '', 幣別: p.currency, [GOOGLE.BACKUP]: JSON.stringify(p) } })),
  bring: (found, t) => { plans = newer(plans, found, t); savePlans(); }
};
