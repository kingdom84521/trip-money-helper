import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { CurrencyBook } from '../../backend/common/currency-book.js';
import { expenseEntries, netTotals } from '../../backend/personal/domain/expense-ledger.js';
import { currentStepKey, schedule, withKeys } from '../../backend/personal/domain/itinerary.js';
import { buyerAccounts } from '../../backend/personal/domain/purchase-accounts.js';
import { chooseWish, isBought, PurchaseKind, settlePurchase, wishesOf } from '../../backend/personal/domain/purchase.js';
import { expectedRefund, refundShops } from '../../backend/personal/domain/tax-refund.js';

import { pagesFor } from '../../backend/personal/services/sync/sheet-pages.js';

const answers = JSON.parse(readFileSync(new URL('../golden/answers.json', import.meta.url)));
const TODAY = '2027-02-23';
const TOLERANCE = 1e-6;

/** JSON 沒有 NaN 和 undefined，而且小數會有很小的誤差。 */
function assertSame(actual, expected, path = '') {
  if (typeof expected === 'number') {
    assert.ok(Math.abs(actual - expected) < TOLERANCE, `${path}: ${actual} 應該是 ${expected}`);
  } else if (expected && typeof expected === 'object') {
    assert.equal(
      Object.keys(actual ?? {}).length,
      Object.keys(expected).length,
      `${path}: 欄位數量不一樣\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`
    );
    Object.keys(expected).forEach(key => assertSame(actual[key], expected[key], `${path}.${key}`));
  } else {
    assert.equal(actual, expected, path);
  }
}

const plainJson = value => JSON.parse(JSON.stringify(value));

function eachWorld(check) {
  answers.forEach(({ world, expected }, index) => {
    const money = new CurrencyBook(world.state);
    check({ world, expected, money, path: `第 ${index + 1} 組` });
  });
}

/**
 * 故意跟舊版不一樣的地方：東西都刪掉了、但是收過的錢還沒退的人，舊版會不見，新版看得到要退多少。
 * 新版的行為寫在 features/rules/buying-for-others.feature，這裡只比對舊版也有的人。
 */
const isInOldSite = purchases => who =>
  purchases.some(({ kind, who: name }) => name === who && [PurchaseKind.ITEM, PurchaseKind.FEE].includes(kind));

/**
 * 故意跟舊版不一樣的地方：團裡寫的是別人付的（換過「我是誰」），舊版還是算成自己付的。
 * 新版的行為寫在 features/sync/google-sheet.feature，這幾筆「我付的」不跟舊版比。
 */
const isPaidByOther = (record, me) => {
  const payer = record?.opened?.payer;
  return Boolean(payer) && payer !== me;
};

describe('改版前後算出來的答案一樣', () => {
  it('我的花費：每一筆付了多少、分擔多少、總共花了多少', () => {
    eachWorld(({ world, expected, money, path }) => {
      const person = { me: world.trip.me, money, members: world.state.names };
      const entries = expenseEntries(world.records, world.state.spends, person);
      const legacyShape = entries.map(({ proxy, record, order, localCurrency, refunded, ...rest }) => ({
        ...rest,
        out: localCurrency,
        back: refunded,
        ...(record && { r: record }),
        ...(order && { o: order })
      }));
      const known = expected.entries.map((entry, index) =>
        isPaidByOther(entry.r, person.me) ? { ...entry, paid: legacyShape[index].paid } : entry
      );
      assertSame(plainJson(legacyShape), known, `${path} entries`);
      assertSame(netTotals(entries, money), expected.spent, `${path} spent`);
    });
  });

  it('退稅：每一家店的進度和可以退多少', () => {
    eachWorld(({ world, expected, money, path }) => {
      const shops = refundShops(world.records, money).map(({ shortfall, refund, ...shop }) => ({
        ...shop,
        left: shortfall,
        back: refund
      }));
      assertSame(plainJson(shops), expected.shops, `${path} shops`);
      assertSame(
        world.records.map(record => expectedRefund(record, money)),
        expected.refunds,
        `${path} refunds`
      );
    });
  });

  it('代購：志願序、小計，以及要跟每個人收多少', () => {
    eachWorld(({ world, expected, money, path }) => {
      const purchases = world.purchases.map(settlePurchase);
      assertSame(plainJson(purchases), expected.purchases, `${path} purchases`);
      const accounts = buyerAccounts(purchases, money).map(({ shipping, rule, ...account }) => ({
        ...account,
        ...(rule && { rule }),
        fees: shipping.map(({ fee, ...share }) => ({ f: fee, ...share }))
      }));
      const isKnown = isInOldSite(purchases);
      assertSame(plainJson(accounts.filter(({ who }) => isKnown(who))), expected.buyers, `${path} buyers`);
      const chosen = purchases
        .filter(p => p.kind === PurchaseKind.ITEM)
        .map(p => wishesOf(p).map((_, i) => (isBought(p) ? null : chooseWish(p, i))));
      assertSame(
        plainJson(chosen).map(list => list.map(p => p && { ...p, at: 0 })),
        expected.chosen.map(list => list.map(p => p && { ...p, at: 0 })),
        `${path} chosen`
      );
    });
  });

  it('行程：重新排的時間、搭哪一班車，以及現在在哪一站', () => {
    eachWorld(({ world, expected, path }) => {
      const steps = withKeys(world.state.plan[0].steps);
      const { rides } = world.state;
      assertSame(plainJson(steps), expected.steps, `${path} steps`);
      const times = [null, world.now].map(now => schedule({ date: TODAY, steps, marks: world.marks, now, rides }));
      assertSame(plainJson(times), expected.schedule, `${path} schedule`);
      const stops = [false, true].map(isFollowing =>
        currentStepKey({ date: TODAY, steps, marks: world.marks, now: world.now, rides, isFollowing })
      );
      assertSame(stops, expected.stops, `${path} stops`);
    });
  });

  it('試算表：每一頁的每一列（花費多了「代購」這一欄）', () => {
    eachWorld(({ world, expected, money, path }) => {
      const { me } = world.trip;
      const purchases = world.purchases.map(settlePurchase);
      const entries = expenseEntries(world.records, world.state.spends, { me, money, members: world.state.names });
      const context = {
        entries,
        records: world.records,
        purchases,
        items: purchases.filter(p => p.kind === PurchaseKind.ITEM),
        money
      };
      pagesFor({ solo: false }).forEach(page => {
        const isKnown = isInOldSite(purchases);
        const isOld = ({ id }) => !id.startsWith('owe:') || isKnown(id.slice('owe:'.length));
        const lines = plainJson(page.lines(context))
          .filter(isOld)
          .map(line => ({
            ...line,
            cells: Object.fromEntries(Object.entries(line.cells).filter(([name]) => name !== '代購'))
          }));
        const known = expected.sheets[page.title].map((line, index) =>
          page.part === '' && isPaidByOther(entries[index].record, me)
            ? { ...line, cells: { ...line.cells, 我付的: lines[index].cells.我付的 } }
            : line
        );
        assertSame(lines, known, `${path} ${page.title}`);
      });
    });
  });
});
