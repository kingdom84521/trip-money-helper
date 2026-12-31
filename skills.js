// 給 AI 用的 skill（說明書），不限哪一家：說明在做什麼，按一下就能複製。內容放在 skills/，一個資料夾一個，這裡只負責顯示。
const SKILLS = [
  {
    id: 'travel-itinerary-sheet',
    name: '排行程',
    about: '問你想怎麼玩，查好景點、餐廳、飯店和班次，把每天經過的每一站寫進試算表，在這裡的「行程」就看得到。'
  },
  {
    id: 'expense-split-sheet',
    name: '分帳表',
    about: '把收據、訂單整理成一筆一筆的消費填進試算表。沒有用這個 app 的話，會做出一份能算誰要給誰多少錢的分帳表。'
  }
];
const skillText = {}; // 打開這一頁就先讀好，按複製的時候才來得及
let shownSkill = ''; // 點開來看的那一個，一次只開一個
async function loadSkills() {
  await Promise.all(
    SKILLS.filter(s => !skillText[s.id]).map(async s => {
      try {
        const res = await fetch('skills/' + s.id + '/SKILL.md');
        if (res.ok) skillText[s.id] = await res.text();
      } catch (e) {
        /* 沒有網路，按鈕就先不能按 */
      }
    })
  );
  if (view === 'skills') draw(true);
}
function openSkills() {
  shownSkill = '';
  into('skills');
  loadSkills();
}
function skillsView() {
  const copy = async s => {
    try {
      await navigator.clipboard.writeText(skillText[s.id]);
      say('已經複製了。');
    } catch (e) {
      say('沒有複製到，請點開內容自己選取。');
    }
  };
  const fold = id => {
    // 按的那一塊留在畫面上，不然收起來之後會跳到別的地方
    shownSkill = shownSkill === id ? '' : id;
    draw(true);
    document.getElementById('skill-' + id).scrollIntoView({ block: 'nearest' });
  };
  return [
    h('header', {}, h('h1', {}, '用 AI 幫忙'), backLink()),
    h(
      'main',
      {},
      h('p', {}, '複製後貼給你用的 AI，它就會照著做。'),
      SKILLS.map(s =>
        h(
          'section',
          { class: 'box', id: 'skill-' + s.id },
          h('h2', {}, s.name),
          h('p', {}, s.about),
          h('button', { type: 'button', class: 'small solid-go', disabled: !skillText[s.id], onclick: () => copy(s) }, '複製'),
          h(
            'button',
            { type: 'button', class: 'fold', 'aria-expanded': String(shownSkill === s.id), onclick: () => fold(s.id) },
            shownSkill === s.id ? '收起來' : '看內容'
          ),
          shownSkill === s.id && h('pre', {}, skillText[s.id] || '現在讀不到，請看一下網路。')
        )
      )
    )
  ];
}
