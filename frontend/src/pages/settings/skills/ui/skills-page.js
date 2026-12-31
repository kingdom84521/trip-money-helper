import { baseUrl } from '../../../../shared/config/index.js';
import { copyText, flag, h } from '../../../../shared/lib/index.js';
import { button, heading, pageHeader, showToast } from '../../../../shared/ui/index.js';

/** 給 AI 用的說明書，不限哪一家。內容放在 public/skills，一個資料夾一個，這裡只負責顯示和複製。 */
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
const texts = new Map(); // 打開這一頁就先讀好，按複製的時候才來得及

async function load(page) {
  const missing = SKILLS.filter(({ id }) => !texts.has(id));
  await Promise.all(
    missing.map(async ({ id }) => {
      const response = await fetch(`${baseUrl}skills/${id}/SKILL.md`).catch(() => null);
      if (response?.ok) texts.set(id, await response.text());
    })
  );
  page.redraw();
}

const copy = id => async () => showToast((await copyText(texts.get(id))) ? '已經複製了。' : '沒有複製到，請點開內容自己選取。');

/** 一次只開一個。按的那一塊留在畫面上，不然收起來之後會跳到別的地方。 */
function toggle(page, id) {
  page.set({ shown: page.state.shown === id ? '' : id });
  document.getElementById(`skill-${id}`).scrollIntoView({ block: 'nearest' });
}

function skillBox(page, { id, name, about }) {
  const isShown = page.state.shown === id;
  return h(
    'section',
    { class: 'box skill', id: `skill-${id}` },
    heading(name),
    h('p', {}, about),
    button('複製', copy(id), { kind: 'go', disabled: !texts.has(id) }),
    h(
      'button',
      { type: 'button', class: 'fold', 'aria-expanded': flag(isShown), onclick: () => toggle(page, id) },
      isShown ? '收起來' : '看內容'
    ),
    isShown && h('pre', {}, texts.get(id) || '現在讀不到，請看一下網路。')
  );
}

export const skillsPage = {
  name: 'skills',
  start: () => ({ shown: '' }),
  onShow: load,
  render: page => ({
    header: pageHeader(page, '用 AI 幫忙'),
    main: [h('p', {}, '複製後貼給你用的 AI，它就會照著做。'), SKILLS.map(skill => skillBox(page, skill))]
  })
};
