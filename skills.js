// 給 Claude 用的 skill：說明在做什麼，按一下就能複製。內容放在 skills/，一個資料夾一個，這裡只負責顯示。
const SKILLS = [
  { id: 'travel-itinerary-sheet', name: '排行程', about: '問你想怎麼玩，查好景點、餐廳、飯店和班次，把每天經過的每一站寫進試算表，在這裡的「行程」就看得到。' },
  { id: 'expense-split-sheet', name: '分帳表', about: '把收據、訂單整理成一筆一筆的消費填進試算表。沒有用這個 app 的話，會做出一份能算誰要給誰多少錢的分帳表。' }
];
const skillText = {}; // 打開這一頁就先讀好，按複製的時候才來得及
async function loadSkills() {
  await Promise.all(SKILLS.filter(s => !skillText[s.id]).map(async s => {
    try { const res = await fetch('skills/' + s.id + '/SKILL.md'); if (res.ok) skillText[s.id] = await res.text(); } catch (e) { /* 沒有網路，按鈕就先不能按 */ }
  }));
  if (view === 'skills') draw(true);
}
function openSkills() { into('skills'); loadSkills(); }
function skillsView() {
  const copy = async s => { try { await navigator.clipboard.writeText(skillText[s.id]); say('已經複製了。'); } catch (e) { say('沒有複製到，請點開內容自己選取。'); } };
  const open = id => (document.querySelector('#skill-' + id) || {}).open; // 重畫的時候，點開的還是開著
  return [h('header', {}, h('h1', {}, '用 Claude 幫忙'), backLink()),
    h('main', {}, h('p', {}, '複製後貼給 Claude，請它存成 skill，之後就能叫它做這件事。'),
      SKILLS.map(s => h('section', { class: 'box' }, h('h2', {}, s.name), h('p', {}, s.about),
        h('button', { type: 'button', class: 'small solid-go', disabled: !skillText[s.id], onclick: () => copy(s) }, '複製'),
        h('details', { id: 'skill-' + s.id, open: open(s.id) ? '' : null }, h('summary', {}, '看內容'), h('pre', {}, skillText[s.id] || '現在讀不到，請看一下網路。')))))];
}
