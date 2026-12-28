// 重新整理，或是手機把網站關掉又打開時，回到剛才那一頁，填到一半的內容也還在。
// 離開網頁的那一刻記下人在哪裡：sessionStorage 給重新整理用，localStorage 給關掉再打開用（只算半小時內的）。
const SOON = 30 * 60000, PLACE = 'split_place';
const PASSING = ['wait', 'who', 'keep', 'connect']; // 打開時自己會決定要不要出現的畫面，不用記
let returning = null; // 等那一團打開之後要回去的地方

function keepPlace() {
  if (PASSING.includes(view)) return;
  const text = JSON.stringify({ at: Date.now(), trip: trip ? trip.id : '', view, trail, y: scrollY,
    form: { dayAt, stopAt, itemAt, buyerAt, buyAt, photoAt, order, spend, repay, saved, claim, claimExtra, quick, edit, got, joining, sharing, fresh } });
  store.set(PLACE, text);
  try { sessionStorage.setItem(PLACE, text); } catch (e) { /* 沒有就用 localStorage 的 */ }
}
addEventListener('pagehide', keepPlace);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepPlace(); });

// 這次打開要不要回到剛才那一頁。從捷徑、通知或別的團的網址進來的，就去它要去的地方
function lastPlace() {
  const query = new URLSearchParams(location.search), again = (history.state || {}).depth !== undefined, to = query.get('go');
  let p = null; // again 是重新整理：瀏覽器還留著這一頁的紀錄
  if (again) try { p = JSON.parse(sessionStorage.getItem(PLACE)); } catch (e) { /* 看不懂就當作沒有 */ }
  p = p || parsed(PLACE, null);
  if (!p || !VIEWS()[p.view] || location.hash) return null;
  const here = query.get('s') || '';
  if (again) return (here ? p.trip === here : to || !p.trip) ? p : null;
  return Date.now() - p.at < SOON && (to === 'last' || (here && p.trip === here)) ? p : null;
}
// 那一團已經打開了，回到剛才那一頁
function putBack() {
  const p = returning;
  returning = null;
  if (!p || p.trip !== (trip ? trip.id : '')) return false;
  if (((history.state || {}).depth || 0) !== p.trail.length) { // 關掉再打開的，瀏覽器沒有之前的紀錄，補回去才能按返回
    history.replaceState({ depth: 0 }, '', location.href);
    p.trail.forEach((x, i) => history.pushState({ depth: i + 1 }, '', location.href));
  }
  trail = p.trail; view = p.view;
  ({ dayAt, stopAt, itemAt, buyerAt, buyAt, photoAt, order, spend, repay, saved, claim, claimExtra, quick, edit, got, joining, sharing, fresh } = { ...p.form });
  try { draw(true); } catch (e) { // 那一頁要的東西已經不在了
    history.replaceState({ depth: 0 }, '', location.href);
    trail = [];
    return false;
  }
  scrollTo(0, p.y);
  return true;
}
