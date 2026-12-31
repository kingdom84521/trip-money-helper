import { continueOpening, keepAddress } from '../../../../features/open-trip/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, heading, highlightBox, pageHeader, textField } from '../../../../shared/ui/index.js';

const canJoinByName = () => api.members.canJoinByName(currentTrip.id);

async function enter(page, work) {
  const isDone = await page.run(work);
  if (!isDone) return;
  keepAddress();
  await page.run(() => continueOpening(page));
}

/** 確定是這個人：換手機帶過來的、名單上的，或是舊的程式只有名字。 */
const confirm = page =>
  enter(page, async () => {
    const { picked } = page.state;
    if (picked.member) api.members.adopt(currentTrip.id, picked);
    else if (picked.tag) await api.members.claim(currentTrip.id, picked.tag);
    else api.members.choose(currentTrip.id, picked.name);
  });

const confirmBox = page =>
  highlightBox(
    h('p', {}, `你是${page.state.picked.name}嗎？${canJoinByName() ? '' : '選了就不能換。'}`),
    h(
      'div',
      { class: 'pair' },
      button('不是', () => page.set({ picked: null }), { disabled: page.isBusy }),
      button('是我', () => confirm(page), { kind: 'solid', disabled: page.isBusy })
    )
  );

const choices = (page, people) =>
  people.map(person => button(person.name, () => page.set({ picked: person }), { kind: 'choice', disabled: page.isBusy }));

function joinForm(page) {
  const people = api.members.unclaimed(currentTrip.id);
  const join = () => enter(page, () => api.members.join(currentTrip.id, page.state.name));
  return [
    textField('你的名字', { id: 'name', value: page.state.name, maxlength: '20', onType: name => page.type({ name }) }),
    button('加入', join, { kind: 'go', disabled: page.isBusy }),
    people.length > 0 && box(heading('已經在名單上'), choices(page, people))
  ];
}

const oldChoices = page =>
  choices(
    page,
    currentTrip.context.members.map(name => ({ name }))
  );

/** 第一次進一起的團，自己取名字，或是從名單上選自己。params 的 candidate 是舊手機的網址說的那個人。 */
export const memberPage = {
  name: 'member',
  start: ({ candidate = null } = {}) => ({ name: '', picked: candidate }),
  render(page) {
    const form = canJoinByName() ? joinForm : oldChoices;
    return {
      header: pageHeader(page, canJoinByName() ? '你叫什麼名字？' : '你是誰？', { onBack: () => page.reset('trips') }),
      main: page.state.picked ? confirmBox(page) : form(page)
    };
  }
};
