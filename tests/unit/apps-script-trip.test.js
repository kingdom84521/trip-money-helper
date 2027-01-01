import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeServices } from '../support/fake-services.js';
import { createPhone } from '../support/test-backend.js';

/** 以前開的團還在用試算表自己的 Apps Script，搬到新的後端之前和之後，手機都要能用。 */
const ID = 'AKfycb'.padEnd(72, 'x');
const ELEVEN_MINUTES = '2027-02-23T10:23:00';

function openTrip(names) {
  const services = new FakeServices();
  const { key, ledger } = services.openOldLedger(ID, names);
  const newPhone = async () => {
    const phone = createPhone(services);
    await phone.api.trips.join(`https://example.com/?s=${ID}&k=${key}`);
    return phone;
  };
  /** 名單代號出來以前就選好自己是誰的人。 */
  const oldUser = async name => {
    const phone = await newPhone();
    phone.api.members.choose(ID, name);
    await phone.api.trips.refresh(ID);
    return phone;
  };
  return { services, key, script: ledger.script, newPhone, oldUser };
}

const me = api => api.trips.find(ID).me;
const dinner = api => ({ ...api.expenses.draft(ID), split: true, item: '晚餐', type: '餐飲', amount: '1000' });

test('全部放開之後，其他人自動認領回來，弄丟手機的人可以重新選自己', async () => {
  const { script, oldUser, newPhone } = openTrip(['阿德', '小美']);
  const { api: de } = await oldUser('阿德');
  await oldUser('小美'); // 這支手機弄丟了
  script.context.letEveryoneRejoin();
  await de.trips.refresh(ID);
  const { api: mei } = await newPhone();
  const [person] = mei.members.unclaimed(ID);
  assert.equal(person.name, '小美');
  await mei.members.claim(ID, person.tag);
  assert.deepEqual([me(mei), de.members.canRename(ID), mei.members.canRename(ID)], ['小美', true, true]);
});

test('先用舊的程式、之後換成新的：不用再選一次，換程式以前記的也在', async () => {
  const { services, oldUser } = openTrip(['阿德', '小美']);
  services.isLegacyLedger = true;
  const { api: de } = await oldUser('阿德');
  await de.expenses.saveAndShare(dinner(de));
  assert.equal(de.members.canRename(ID), false);
  services.isLegacyLedger = false;
  await de.trips.refresh(ID);
  assert.equal(de.members.canRename(ID), true);
  await de.members.rename(ID, '德哥');
  assert.equal(de.expenses.list(ID)[0].record.opened.payer, '德哥');
});

test('搬到新的後端之後，朋友的手機不用做任何事，還是同一個人', async () => {
  const { services, key, oldUser } = openTrip(['阿德', '小美']);
  const phone = await oldUser('阿德');
  const file = services.google.addOthers('搬過來的旅行');
  const room = services.worker.groups.get(ID);
  const { error } = await room.create({ key, sheet: file.id, kind: 'new-trip', grant: 'forever' });
  assert.equal(error, undefined);
  ['阿德', '小美'].forEach((name, i) => file.tabs.find(tab => tab.title === '分帳設定').put(i + 1, 0, name));
  services.worker.groups.restart(ID);
  await phone.api.trips.refresh(ID);
  assert.equal(phone.api.trips.find(ID).title, '測試旅行'); // 剛剛才問過，先用原本的
  phone.setTime(ELEVEN_MINUTES);
  await phone.api.trips.refresh(ID);
  assert.deepEqual([phone.api.trips.find(ID).title, me(phone.api)], ['搬過來的旅行', '阿德']);
  await phone.api.expenses.saveAndShare(dinner(phone.api));
  await phone.api.members.rename(ID, '德哥');
  assert.equal(me(phone.api), '德哥');
});
