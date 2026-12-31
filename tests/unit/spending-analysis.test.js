import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CurrencyBook } from '../../backend/common/currency-book.js';
import { analyzeSpending, toPercents } from '../../backend/personal/domain/spending-analysis.js';

const money = new CurrencyBook({
  currencies: [
    { name: '日圓', unit: '日圓', digits: 0 },
    { name: '台幣', unit: '元', digits: 0 }
  ],
  rates: { 現金: 0.21 }
});
const spent = (type, amount, extra = {}) => ({
  date: '2027-02-23',
  type,
  currency: '日圓',
  rate: 0.21,
  paid: amount,
  share: amount,
  proxy: 0,
  ...extra
});

describe('花費分析', () => {
  it('代購自己是一類，不會算進原本的類別', () => {
    const { categories, proxy, total } = analyzeSpending([spent('購物', 5000, { proxy: 1600 }), spent('餐飲', 1000)], money);
    assert.deepEqual(
      categories.map(c => [c.name, c.amount]),
      [
        ['購物', 3400],
        ['餐飲', 1000],
        ['代購', 1600]
      ]
    );
    assert.equal(proxy, 1600);
    assert.equal(total, 6000);
  });

  it('付台幣的，用那一筆自己的匯率換成日圓', () => {
    const { categories } = analyzeSpending([spent('門票活動', 2100, { currency: '台幣', rate: 0.21 })], money);
    assert.equal(Math.round(categories[0].amount), 10000);
  });

  it('還沒分攤的先算自己付的', () => {
    const { total } = analyzeSpending([spent('餐飲', 0, { share: null, paid: 800 })], money);
    assert.equal(total, 800);
  });

  it('每天分成自己的和代購，照日期排', () => {
    const { days } = analyzeSpending([spent('購物', 300, { proxy: 100 }), spent('餐飲', 50, { date: '2027-02-21' })], money);
    assert.deepEqual(days, [
      { date: '2027-02-21', own: 50, proxy: 0 },
      { date: '2027-02-23', own: 200, proxy: 100 }
    ]);
  });

  it('沒有花費就什麼都沒有', () => {
    assert.deepEqual(analyzeSpending([], money), { categories: [], days: [], proxy: 0, total: 0 });
  });

  it('百分比加起來一定是 100', () => {
    assert.deepEqual(toPercents([1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(toPercents([0, 0]), [0, 0]);
  });
});
