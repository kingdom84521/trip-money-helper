// 現在是哪一天、幾點，以及時間到了要變的畫面。
//   還沒到那天的行程不能打勾，也不能記帳。
//   記一筆時，日期和在哪一站花的跟著現在走，開始填了就不再變。
//   app 一直開著也會自己更新，不用重新整理。
let dev = parsed('split_dev', {}); // { email, on }，開發人員模式：哪一個帳號可以用、現在有沒有打開
const two = n => String(n).padStart(2, '0');
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const nowText = () => today() + ' ' + nowMin();
// 還沒到那天的都擋住。開發人員模式全部解開
const opened = date => Boolean(dev.on) || date <= today();

// ----- 記帳的日期和哪一站 -----
const EARLY = '還沒到那天，不能先記。';
const savedOf = f => records.find(r => r.id === f.id);
// 還沒到那天。以前就記好的，日期沒有改就還可以存
const tooEarly = f => !opened(f.date) && (savedOf(f) || {}).date !== f.date;
// 只有今天才知道人在哪一站（開發人員模式把後面的日子也當作今天）。改回原本的日期，就是原本那一站
const stopOn = f => {
  const old = savedOf(f);
  return old && old.date === f.date && old.trip === f.trip ? old.stop || '' : stopIf(f.date);
};
const stopIf = date => (date === today() || (dev.on && date > today()) ? stopNow(date) : '');
function followNow(f) {
  if (!f.auto || num(f.amount) || (f.item || '').trim()) return;
  f.date = today();
  if ('stop' in f) f.stop = stopNow();
}
// 只換日期和哪一站，不重畫整頁，正在打的字才不會不見
function showWhen(f) {
  const date = document.getElementById('date'),
    where = document.querySelector('.where');
  if (date) {
    if (lastDay(f)) date.max = lastDay(f);
    else date.removeAttribute('max');
    if (date.value !== f.date && document.activeElement !== date) date.value = f.date;
  }
  if (where) where.replaceWith(stopField(f));
}
const lastDay = f => (dev.on ? null : f.date > today() ? f.date : today());

// ----- 時間到了 -----
// 每秒看一次分鐘有沒有變，這樣手機睡著再打開、換時區、改時間都會馬上更新
let shown = '';
function onTime() {
  const now = nowText();
  if (document.hidden || busy || now === shown) return; // 正在儲存的話，下一秒再看
  shown = now;
  if (['day', 'stop'].includes(view)) return draw(true);
  const f = { quick, spend, edit, repay }[view];
  if (f) {
    followNow(f);
    showWhen(f);
  }
}
setInterval(onTime, 1000);
['visibilitychange', 'pageshow', 'focus'].forEach(name =>
  (name === 'visibilitychange' ? document : window).addEventListener(name, onTime)
);

// ----- 開發人員模式 -----
// 跟安卓一樣，在「我的團」連點標題 7 下，下面才會出現開關。開著就一直在，關著的話下次打開 app 要重新點。只有這個專案在 GitHub 的 contributor 打得開。
// 不用登入：連接試算表的 Google 信箱，跟公開的 commit 紀錄裡的作者（包含 Co-authored-by）信箱一樣就是。
// 比對在這支手機上做，信箱不會送出去。這裡沒有伺服器，所以只是不讓其他人看到開關，不是保護資料的鎖。
const COMMITS = 'https://api.github.com/repos/kingdom84521/trip-money-helper/commits?per_page=100&page=';
const myEmail = () => (link.email || '').trim().toLowerCase();
const isContributing = () => Boolean(myEmail()) && store.get('split_contributor') === myEmail();
const isDev = () => isContributing() && dev.email === myEmail();
async function isContributor(email) {
  for (let page = 1; ; page++) {
    const res = await fetch(COMMITS + page),
      list = res.ok ? await res.json() : null;
    if (!list) throw new Error();
    if (
      list.some(({ commit }) =>
        [commit.author.email, ...[...commit.message.matchAll(/^co-authored-by:.*<([^>]+)>/gim)].map(m => m[1])].some(
          x => x.toLowerCase() === email
        )
      )
    )
      return true;
    if (list.length < 100) return false;
  }
}
// 每次打開 app 在背後讀一次。讀不到（沒有網路、GitHub 說太多次了）就用上次的，下次打開再讀
let asked = '';
async function checkDev() {
  const email = myEmail();
  if (!email || asked === email) return;
  asked = email;
  try {
    store.set('split_contributor', (await isContributor(email)) ? email : '');
  } catch (e) {
    return;
  }
  if (view === 'groups' && !busy && dev.email === email) draw(true);
}
let taps = 0,
  tapTimer = 0;
function tapDev() {
  // 不是 contributor 的話，點了什麼都不會發生
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {
    taps = 0;
  }, 1500);
  if (++taps < 7) return;
  taps = 0;
  if (!isContributing()) return;
  if (!isDev()) {
    dev = { email: myEmail(), on: false };
    store.set('split_dev', JSON.stringify(dev));
    draw(true);
  }
  say('你現在是開發人員了。');
}
// 關著的時候把 app 關掉，下次打開就要重新點 7 下。只是重新整理的不算
function hideDev() {
  if (!dev.on && dev.email) {
    dev = {};
    store.set('split_dev', '{}');
  }
}
const devSwitch = () =>
  isDev() &&
  h(
    'section',
    { class: 'box' },
    toggle('開發人員模式', Boolean(dev.on), setDev),
    dev.on && [
      h(
        'p',
        { class: 'muted' },
        wiping === 'lost' ? '有紀錄還沒存到試算表，清空就救不回來了。' : '只清這台裝置，Google 試算表不會動。'
      ),
      h(
        'button',
        { type: 'button', class: 'small', disabled: busy, onclick: wipe },
        busy ? '處理中' : wiping ? '確定清空' : '清空紀錄，從頭開始'
      )
    ]
  );
// 清空這台裝置，回到第一次打開的樣子。按第一次先同步，存不上去的會先提醒；按第二次才清
let wiping = '';
async function wipe() {
  if (!wiping)
    return send(async () => {
      await still();
      const only = trips().some(t => t.local === true || t.local === 'ask' || (!t.solo && !t.me)) || !connected();
      wiping = (await syncNow()) && !only && !waitingPhotos().length ? 'saved' : 'lost';
      syncError = '';
    });
  busy = true;
  draw(true); // 不要再同步、也不要再按
  await still();
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith('split_'))
      .forEach(k => localStorage.removeItem(k));
    sessionStorage.removeItem(PLACE);
  } catch (e) {
    /* 清不掉就算了 */
  }
  await new Promise(ok => {
    const ask = indexedDB.deleteDatabase('split-photos');
    ask.onsuccess = ask.onerror = ask.onblocked = ok;
  });
  if (window.caches) await caches.delete('split-url').catch(() => {});
  link = {}; // 離開之前如果剛好又存了一次，也是空的
  location.replace(location.pathname);
}
// 打勾另外存，關掉之後不會混進真的行程；記的帳是真的
const doneKey = () => (dev.on ? 'split_done_dev' : 'split_done');
function setDev(on) {
  dev = { ...dev, on };
  store.set('split_dev', JSON.stringify(dev));
  done = parsed(doneKey(), {});
  following = '';
  showDev();
  draw(true);
}
// 解除限制的時候，上面一直有一條，才不會忘記關
function showDev() {
  const bar = document.querySelector('.dev');
  if (bar) bar.remove();
  if (dev.on)
    document.body.prepend(
      h(
        'div',
        { class: 'dev' },
        h('b', {}, '時間限制已解除，記的帳是真的'),
        h('button', { type: 'button', onclick: () => setDev(false) }, '關掉')
      )
    );
}
