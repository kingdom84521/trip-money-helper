// 搬後端的時候用：同樣的事在 Apps Script 和新的後端各做一次，每一步算出來的都要一樣。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeAppsScript } from '../support/fake-apps-script.js';
import { BANK_ROWS, openGroup } from '../support/fake-group.js';

const NAMES = [...'甲乙丙丁'];
const ROUNDS = 12;
const STEPS = 25;

/** 每次都一樣的亂數，出錯的時候才能重來一次。 */
function randomFrom(seed) {
  let last = seed;
  return () => {
    last = (last * 16807) % 2147483647;
    return last / 2147483647;
  };
}
const plain = value => JSON.parse(JSON.stringify(value));
const round = value =>
  JSON.parse(JSON.stringify(value), (_, each) => (typeof each === 'number' ? Number(each.toPrecision(10)) : each));
// 每個人的代號是隨機的，通知的鑰匙每一份都不一樣，地點的位置和鎖定是新的
const comparable = ({ people, pushKey, places, rides, locks, ...state }) => round(state);

/** 隨機的內容。 */
function createPicker(random) {
  const any = list => list[Math.floor(random() * list.length)];
  const some = list => list.filter(() => random() < 0.6);
  const maybe = (chance, details) => (random() < chance ? details : {});
  const money = () => ({ amount: 1 + Math.floor(random() * 9000), currency: any(['日圓', '台幣']) });
  const date = () => `2027-02-${20 + Math.floor(random() * 6)}`;
  return { any, some, maybe, money, date, random };
}

function pickExpense({ any, some, maybe, money, date, random }) {
  const share = some(NAMES);
  const [first = '甲'] = share;
  return {
    type: '餐飲',
    pay: any(['現金', '刷卡']),
    date: date(),
    item: `第${Math.floor(random() * 1e6)}筆`,
    ...money(),
    share,
    payer: any(NAMES),
    by: any(NAMES),
    ...maybe(0.3, { extra: { [first]: { amount: 10, currency: any(['日圓', '台幣']) } } }),
    ...maybe(0.3, { flag: true }),
    ...maybe(0.4, { open: true, ...maybe(0.5, { paid: money() }) })
  };
}

function pickRepayment({ any, some, date, random }, { debts, owing }) {
  const { from, to, amounts } = any(debts);
  const currency = any(['日圓', '台幣']);
  const lines = owing.filter(line => line.left && line.from === from && line.to === to);
  const items = some(lines).map(line => ({ row: line.row, item: line.item, date: line.date }));
  const amount = random() < 0.5 ? Math.round(amounts[currency]) || 1 : 1 + Math.floor(random() * 500);
  return { from, to, by: from, method: '現金', date: date(), currency, amount, items };
}

function orderSteps({ any, money, date, random }, order) {
  const ref = { row: order.row, item: order.item, date: order.date, amount: order.amount };
  return [
    ['webClaimPayment', ref, { name: any(NAMES), ...money(), pay: '現金', date: date() }],
    ['webClaimExtra', ref, { name: any(NAMES), ...money(), more: random() < 0.5 }],
    ['webUndoExtra', ref, any(NAMES)],
    ['webDropExtra', ref, any(NAMES)],
    ['webRemoveOrder', ref, any(NAMES)],
    ['webSetStop', ref, '瀑布', any(NAMES)],
    ...order.payments.slice(0, 1).map(payment => ['webUndoPayment', ref, payment])
  ];
}

/** 照現在的樣子，隨機挑一件網站做得到的事。 */
function pickStep(picker, state) {
  const last = state.repays.at(-1);
  return picker.any([
    ['webSaveExpense', pickExpense(picker)],
    ['webSaveExpense', pickExpense(picker)],
    ...(state.debts.length ? [0, 1].map(() => ['webSaveRepayment', pickRepayment(picker, state)]) : []),
    ...(last ? [['webUndoRepayment', { ...last, by: last.from }]] : []),
    ...(state.orders.length ? orderSteps(picker, picker.any(state.orders)) : [])
  ]);
}

const outcome = async work => {
  try {
    const { state, ...result } = await work();
    return { ...round(plain(result)), state: comparable(plain(state)) };
  } catch (error) {
    return { error: error.message };
  }
};

test('隨機做各種事，新的後端跟原本的每一步都一樣', async () => {
  let done = 0;
  for (let seed = 1; seed <= ROUNDS; seed++) {
    const picker = createPicker(randomFrom(seed * 7919));
    const old = fakeAppsScript(BANK_ROWS, { names: NAMES });
    const now = await openGroup({ names: NAMES });
    for (let step = 0; step < STEPS; step++) {
      const [name, ...args] = pickStep(picker, plain(old.post('webLoad')));
      const id = `${seed}-${step}`;
      const [before, after] = [
        await outcome(async () => old.post(name, id, ...plain(args))),
        await outcome(() => now.post(name, id, ...plain(args)))
      ];
      assert.deepEqual(after, before, `${name} ${JSON.stringify(args)}`);
      if (!before.error) done++;
    }
    const texts = sheet => sheet.filter(text => text !== '' && text !== 'undefined').map(String);
    assert.deepEqual(
      texts(now.sheet('分帳結果').texts),
      texts(Array.from(old.sheet('分帳結果').data.flat(), text => text ?? ''))
    );
  }
  assert(done > ROUNDS * STEPS * 0.4, `只成功了 ${done} 步`);
});
