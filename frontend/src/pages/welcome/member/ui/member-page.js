import { chooseMember, continueOpening } from '../../../../features/open-trip/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { h } from '../../../../shared/lib/index.js';
import { button, highlightBox, pageHeader } from '../../../../shared/ui/index.js';

async function confirm(page) {
  chooseMember(page.state.name);
  await page.run(() => continueOpening(page));
}

const confirmBox = page =>
  highlightBox(
    h('p', {}, `你是${page.state.name}嗎？選了就不能換。`),
    h(
      'div',
      { class: 'pair' },
      button('不是', () => page.set({ name: '' }), { disabled: page.isBusy }),
      button('是我', () => confirm(page), { kind: 'solid', disabled: page.isBusy })
    )
  );

/** 第一次進一起的團，選自己是誰。不能換成另一個人，因為那個人可能已經在用自己的手機記了。 */
export const memberPage = {
  name: 'member',
  start: () => ({ name: '' }),
  render: page => ({
    header: pageHeader(page, '你是誰？', { onBack: () => page.reset('trips') }),
    main: page.state.name
      ? confirmBox(page)
      : currentTrip.context.members.map(name => button(name, () => page.set({ name }), { kind: 'choice' }))
  })
};
