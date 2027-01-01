import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openGroup } from '../support/fake-group.js';

/** 一起的團，開團的人鎖定那一天的行程。 */
async function openPlanned() {
  const g = await openGroup();
  g.sheet('分帳行程').fill(2, [
    ['2027/2/22', '10:07', '本町 C16 (地鐵站)', '', '地鐵', 12],
    ['2027/2/22', '10:19', '大阪港 C11 (地鐵站)'],
    ['2027/2/23', '09:00', '奈良公園']
  ]);
  g.sheet('時刻表').fill(2, [
    ['2027/2/22', '本町 C16', '大阪港 C11', '中央線', '', 12, "'10:07 15"],
    ['2027/2/23', '難波', '奈良', '近鐵', '', 40, "'8:00"]
  ]);
  await g.load();
  return g;
}

const lock = (g, date, secret = g.owner) => g.write('webLockDay', date, secret);

test('鎖定之後改試算表，鎖定的那一份不會變；重新啟動也還在', async () => {
  const g = await openPlanned();
  const { state } = await lock(g, '2027-02-22');
  assert.deepEqual(Object.keys(state.locks), ['2027-02-22']);
  assert.deepEqual(state.locks['2027-02-22'].rides, state.rides.slice(0, 1));
  g.sheet('分帳行程').type(3, 3, '海遊館');
  g.restart();
  const { locks, plan } = await g.load();
  assert.deepEqual([locks['2027-02-22'].steps[1].label, plan[0].steps[1].label], ['大阪港 C11 (地鐵站)', '海遊館']);
  await lock(g, '2027-02-22');
  assert.equal((await g.load()).locks['2027-02-22'].steps[1].label, '海遊館');
  await g.write('webUnlockDay', '2027-02-22', g.owner);
  assert.deepEqual((await g.load()).locks, {});
});

test('不是開團的人不能鎖定，也不能解除', async () => {
  const g = await openPlanned();
  await lock(g, '2027-02-22');
  for (const secret of [g.key, '', undefined]) {
    await assert.rejects(() => lock(g, '2027-02-23', secret ?? null), /只有開團的人/);
    await assert.rejects(() => g.write('webUnlockDay', '2027-02-22', secret), /只有開團的人/);
  }
});

test('沒有行程的那一天不能鎖定', async () => {
  const g = await openPlanned();
  await assert.rejects(() => lock(g, '2027-02-25'), /還沒有行程/);
});
