// 行程打勾，以及落後時重新排後面的時間。打勾記在這支手機。
// 重新排的規則：
//   打勾的時間就是離開那裡的時間，後面照走路的時間和時刻表往後推。
//   還沒到原本要離開的時間，就不會提早離開（怕店還沒開）。
//   可以休息的地方（rest）會先縮短，用來追回時間；其他地方照原本要待的時間。
//   搭車一定是時刻表上的班次，挑最早到的那一班。跟原本差不到 3 分鐘就搭原本的那一班。
let done = parsed(doneKey(), {}); // { 哪一團: { 日期: { 行程名稱: '09:30' } } }
let following = ''; // 正在照現在的時間重新排的那一天
const marksOf = date => (opened(date) && (done[trip.id] || {})[date]) || {}; // 還沒到那天就當作都沒有打勾
function mark(date, name, time) {
  const all = { ...marksOf(date) };
  if (time) all[name] = time;
  else delete all[name];
  done = { ...done, [trip.id]: { ...done[trip.id], [date]: all } };
  store.set(doneKey(), JSON.stringify(done));
}
const toMin = t => {
  const m = /^(\d+):(\d+)$/.exec(t || '');
  return m ? m[1] * 60 + Number(m[2]) : null;
};
const toClock = n => String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(Math.round(n) % 60).padStart(2, '0');
const keyOf = s => s.key || s.name;

// 「9:03 07|10:00」變成 [543, 547, 600]
const departures = text =>
  text.split('|').flatMap(part => {
    const [hour, rest] = part.split(':');
    return rest.split(' ').map(m => hour * 60 + Number(m));
  });
function trains(date, from, to) {
  return (data.rides || [])
    .filter(r => r.date === date && r.from === from && r.to === to)
    .flatMap(r => departures(r.times).map(dep => ({ dep, arr: dep + r.min, type: r.type })))
    .sort((a, b) => a.dep - b.dep);
}
// steps 是那天的每一站（key 不會重複，name 是時刻表用的站名），marks 是打勾的時間，now 是現在（不照現在排就是 null）
// 回傳每一站的 { plan 原本幾點到, at 幾點到, leave 幾點離開, ride }
function pace(date, steps, marks, now) {
  const last = steps.reduce((n, s, i) => (marks[keyOf(s)] ? i : n), -1),
    current = steps.findIndex((s, i) => i > last && s.kind !== 'via');
  let at = null,
    before = null,
    lost = false; // lost 是後面沒有車了，之後的時間都算不出來； before 是上一站離開的時間比原本晚多少，沒有寫要走多久時用
  return steps.map((s, i) => {
    const plan = toMin(s.time),
      stay = (s.stay || 0) * 60;
    const here = lost
      ? null
      : i <= last || at === null
        ? plan === null || i <= last || before === null
          ? plan
          : plan + Math.max(0, before)
        : at;
    let leave = null,
      ride = null;
    if (here !== null && !s.end) {
      leave = marks[keyOf(s)]
        ? toMin(marks[keyOf(s)])
        : i < last
          ? plan + stay
          : s.kind === 'via'
            ? plan !== null && plan >= here && plan - here <= 3
              ? plan
              : here
            : Math.max(here + (s.rest ? 0 : stay), plan === null ? 0 : plan + stay);
      if (i === current && now !== null && now > leave) leave = now;
    }
    if (s.to && leave !== null) {
      const all = trains(date, s.name, s.to),
        next = all.filter(t => t.dep >= leave),
        best = next.slice().sort((a, b) => a.arr - b.arr || b.dep - a.dep)[0];
      ride = best
        ? {
            ...best,
            later: next
              .filter(t => t.dep > best.dep)
              .slice(0, 2)
              .map(t => t.dep)
          }
        : all.length
          ? { none: true }
          : { dep: leave, arr: leave + (s.min || 0), later: [] };
    }
    if (ride && ride.none) lost = true;
    at = leave === null || lost ? null : ride ? ride.arr : s.min || s.min === 0 ? leave + s.min : null;
    before = leave !== null && plan !== null ? leave - plan - stay : before;
    return { plan, at: here, leave, ride };
  });
}
