import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeServices } from '../support/fake-services.js';
import { createPhone } from '../support/test-backend.js';

/** 隨機記帳、改帳、刪帳、收退稅、改名字，並且隨機斷線。最後每一步都重按到成功，手機和團裡的帳一定要對得起來。 */
const LEDGER_ID = 'AKfycb'.padEnd(72, 'x');
const RUNS = Number(process.env.RUNS) || 40;
const STEPS = Number(process.env.STEPS) || 12;
const STORE = '松本清';

/** 同一個種子每次都一樣，失敗了才能重現。 */
function randomFrom(seed) {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  return { chance: probability => next() < probability, pick: list => list[Math.floor(next() * list.length)] };
}

/** before 是沒有送到；after 是試算表做了，但是回答沒有送到手機；broken 是做了但是說出錯。 */
function unstable(ledger, random) {
  const { doPost } = ledger.context;
  let isStable = false;
  ledger.context.doPost = event => {
    const problem = isStable || random.chance(0.6) ? '' : random.pick(['before', 'after', 'broken']);
    if (problem === 'before') throw new TypeError('Failed to fetch');
    const answer = doPost(event);
    if (problem === 'after') throw new TypeError('Failed to fetch');
    return problem === 'broken' ? { error: 'Exceeded maximum execution time' } : answer;
  };
  return {
    settle: () => {
      isStable = true;
    }
  };
}

const ACTIONS = {
  add: ({ expenses }, random, count) =>
    expenses.saveAndShare({
      ...expenses.draft(LEDGER_ID),
      split: true,
      item: `第${count}筆`,
      type: '購物',
      amount: String(6000 + count * 100),
      refund: random.chance(0.5),
      store: STORE
    }),
  edit: ({ expenses }, random, count) => {
    const entry = random.pick(expenses.list(LEDGER_ID).filter(({ record }) => record));
    return entry && expenses.saveAndShare({ ...expenses.edit(entry.record.id), amount: String(7000 + count * 100) });
  },
  remove: ({ expenses }, random) => {
    const entry = random.pick(expenses.list(LEDGER_ID).filter(({ record }) => record));
    return entry && expenses.remove(entry.record.id);
  },
  refund: ({ refunds }) => {
    refunds.confirmAll(LEDGER_ID);
    const [shop] = refunds.shops(LEDGER_ID);
    return shop && refunds.receive(LEDGER_ID, shop.key, '500');
  },
  undoRefund: ({ refunds }) => {
    const [shop] = refunds.shops(LEDGER_ID);
    return shop && refunds.undoReceive(LEDGER_ID, shop.key);
  },
  rename: ({ members }, random, count) => members.canRename(LEDGER_ID) && members.rename(LEDGER_ID, `德${count}`),
  refresh: ({ trips }) => trips.refresh(LEDGER_ID)
};

async function playRandomly(seed) {
  const random = randomFrom(seed);
  const services = new FakeServices();
  const { key, ledger } = services.openLedger(LEDGER_ID, ['阿德', '小美']);
  const { api } = createPhone(services);
  await api.trips.join(`https://example.com/?s=${LEDGER_ID}&k=${key}`);
  api.members.choose(LEDGER_ID, '阿德');
  const network = unstable(ledger, random);
  const history = [];
  for (let count = 0; count < STEPS; count++) {
    const name = random.pick(Object.keys(ACTIONS));
    const problem = await Promise.resolve(ACTIONS[name](api, random, count)).then(
      () => '',
      error => {
        assert.ok(error.kind, `${error.stack}`); // 只能是可以給使用者看的錯誤
        return error.message;
      }
    );
    history.push(problem ? `${name}（${problem}）` : name);
  }
  network.settle();
  return { api, history };
}

test('隨機斷線，最後手機和團裡的帳還是對得起來', async () => {
  for (let seed = 1; seed <= RUNS; seed++) {
    const { api, history } = await playRandomly(seed);
    const about = `種子 ${seed}：${history.join('、')}`;
    const mine = () => api.expenses.list(LEDGER_ID).flatMap(({ record }) => record || []);
    const describe = ({ item, amount }) => `${item} ${amount}`;
    try {
      for (const { id } of mine()) await api.expenses.saveAndShare(api.expenses.edit(id));
      await api.trips.refresh(LEDGER_ID);
      const inTrip = api.trips.context(LEDGER_ID).sharedExpenses.map(describe);
      assert.deepEqual(
        inTrip.sort(),
        mine()
          .map(({ opened }) => describe(opened))
          .sort()
      );
      for (const { id } of mine()) await api.expenses.remove(id);
      await api.trips.refresh(LEDGER_ID);
      assert.deepEqual([mine().length, api.trips.context(LEDGER_ID).sharedExpenses.length], [0, 0]);
    } catch (error) {
      throw new Error(`${about}\n${error.message}`, { cause: error });
    }
  }
});
