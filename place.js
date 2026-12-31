// 重新整理時回到剛才那一頁，填到一半的內容也還在。關掉再打開的不算，會從「我的團」開始。
// 離開網頁的那一刻把人在哪裡記在 sessionStorage，關掉就沒有了。
const PLACE = 'split_place';
const PASSING = ['hello', 'wait', 'who', 'keep', 'notify', 'connect']; // 打開時自己會決定要不要出現的畫面，不用記。notify 只問一次，重新整理就直接看行程
let returning = null; // 等那一團打開之後要回去的地方

function keepPlace() {
  if (PASSING.includes(view)) return;
  const text = JSON.stringify({
    at: Date.now(),
    trip: trip ? trip.id : '',
    view,
    trail,
    y: scrollY,
    form: {
      dayAt,
      stopAt,
      itemAt,
      buyerAt,
      buyAt,
      ruleAt,
      photoAt,
      order,
      spend,
      repay,
      saved,
      claim,
      claimExtra,
      quick,
      edit,
      got,
      joining,
      sharing,
      fresh
    }
  });
  try {
    sessionStorage.setItem(PLACE, text);
  } catch (e) {
    /* 記不了就從頭開始 */
  }
}
addEventListener('pagehide', keepPlace);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) keepPlace();
});

// 剛才那一頁。不是重新整理，或是從通知、別的團的網址進來的，就沒有
function lastPlace() {
  if ((history.state || {}).depth === undefined || location.hash) return null; // 重新整理的話，瀏覽器還留著這一頁的紀錄
  let p = null;
  try {
    p = JSON.parse(sessionStorage.getItem(PLACE));
  } catch (e) {
    /* 看不懂就當作沒有 */
  }
  return p && VIEWS()[p.view] && p.trip === (new URLSearchParams(location.search).get('s') || '') ? p : null;
}
// 那一團已經打開了，回到剛才那一頁
function putBack() {
  const p = returning;
  returning = null;
  if (!p || p.trip !== (trip ? trip.id : '')) return false;
  if (((history.state || {}).depth || 0) !== p.trail.length) {
    // 瀏覽器的紀錄對不上，補回去才能按返回
    history.replaceState({ depth: 0 }, '', location.href);
    p.trail.forEach((x, i) => history.pushState({ depth: i + 1 }, '', location.href));
  }
  trail = p.trail;
  view = p.view;
  ({
    dayAt,
    stopAt,
    itemAt,
    buyerAt,
    buyAt,
    ruleAt,
    photoAt,
    order,
    spend,
    repay,
    saved,
    claim,
    claimExtra,
    quick,
    edit,
    got,
    joining,
    sharing,
    fresh
  } = { ...p.form });
  try {
    draw(true);
  } catch (e) {
    // 那一頁要的東西已經不在了
    history.replaceState({ depth: 0 }, '', location.href);
    trail = [];
    return false;
  }
  scrollTo(0, p.y);
  return true;
}
