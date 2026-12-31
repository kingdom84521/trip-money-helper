import { currentTrip } from '../../../../entities/trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { button, deeperRow, muted, note, pageHeader, textField } from '../../../../shared/ui/index.js';

async function rename(page) {
  if (await page.run(() => api.members.rename(currentTrip.id, page.state.name))) page.back();
}

const ownName = page => [
  textField('你的名字', { id: 'name', value: page.state.name, maxlength: '20', onType: name => page.type({ name }) }),
  button('改名字', () => rename(page), { kind: 'go', disabled: page.isBusy }),
  muted('以前記的帳也會一起改。'),
  deeperRow('換到新手機', '', () => page.open('move-phone'))
];

const nameFromElsewhere = () => [
  note('這個名字是在你另一支手機加入的，要在那裡改。'),
  muted('想在這支手機改，就在那支手機的「我的名字」按「換到新手機」，再用這支手機的相機掃。')
];

/** 只能改自己的名字，不能換成別人。 */
export const myNamePage = {
  name: 'my-name',
  start: () => ({ name: currentTrip.info.me }),
  render: page => ({
    header: pageHeader(page, '我的名字'),
    main: api.members.canRename(currentTrip.id) ? ownName(page) : nameFromElsewhere()
  })
};
