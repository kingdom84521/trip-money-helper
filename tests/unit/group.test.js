// 一起的團的後端：用假的 Google 試算表測「新的旅行」的帳本。
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { it as test } from 'node:test';
import { HEADERS } from '../../backend/server/src/ledger/books/new-trip-layout.js';
import { FakeSheet, openGroup } from '../support/fake-group.js';

const TEMPLATE = new URL('../../frontend/public/templates/new-trip.json', import.meta.url);

const tw = amount => ({ amount, currency: '台幣' }),
  jp = amount => ({ amount, currency: '日圓' });
// 丁多出 5,000 日圓（1,000 元），戊多出 2,500 元
const fakeMixed = async () => {
  const g = await openGroup(),
    all = [...'甲乙丙丁戊'];
  fillNames(g, all);
  return await g.spend({
    amount: 32000,
    currency: '台幣',
    payer: '甲',
    share: all,
    extra: { 丁: jp(5000), 戊: tw(2500) },
    item: '飯店'
  });
};
const fillNames = (g, names) => g.sheet('分帳設定') && names.forEach((name, i) => g.sheet('分帳設定').type(i + 2, 1, name));
const near = (a, b) => assert(Math.abs(a - b) < 0.01, a + ' 應該是 ' + b);

test('空白試算表會建好六個分頁，重複執行不會再建', async () => {
  const g = await openGroup({ names: [] });
  assert.deepEqual(
    g.file.sheets.map(s => s.title),
    ['分帳設定', '分帳消費', '分帳付款', '分帳還錢', '分帳行程', '時刻表', '分帳結果']
  );
  await assert.rejects(() => g.create(), /已經開好了/);
  assert.equal(g.file.sheets.length, 7);
  const s = await g.load();
  assert.deepEqual([...s.names], []);
  assert.equal(s.currencies[0].name, '日圓');
  assert.equal(s.rates['現金'], 0.2);
  assert.equal(s.rates['刷卡'], 0.198);
  assert(s.pushKey);
});

test('範本裡有程式會用到的每一個欄位，選單都找得到內容', async () => {
  const t = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8')),
    g = await openGroup();
  const names = n => t.sheets.find(s => s.name === n).columns.map(c => c.name);
  Object.entries(HEADERS).forEach(([sheet, columns]) =>
    columns.forEach(c => assert(names(sheet).includes(c), sheet + ' 少了 ' + c))
  );
  t.sheets
    .flatMap(s => s.columns)
    .flatMap(c => [c, ...(c.rows || [])])
    .map(x => x && x.choices)
    .filter(Boolean)
    .forEach(c => assert(typeof c === 'string' ? t.lists[c] : names(c.sheet).includes(c.column), JSON.stringify(c)));
  const s = g.sheet('分帳消費'),
    at = h => s.column(h);
  s.type(2, at('備註'), '只寫了備註');
  await g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'] });
  assert.equal(s.get(3, at('金額')), 100); // 不會寫到有備註的那一列
});

test('八個人記帳、部分還錢、還清、取消', async () => {
  const g = await openGroup(),
    all = [...'甲乙丙丁戊己庚辛'];
  fillNames(g, all);
  let r = await g.spend({ amount: 8000, payer: '甲', share: all });
  assert.equal(r.each, 1000);
  assert.equal(r.state.debts.length, 7);
  near(r.state.debts[0].amounts['日圓'], 1000);
  near(r.state.debts[0].amounts['台幣'], 200);
  r = await g.give({ from: '乙', to: '甲', amount: 400, by: '乙' });
  assert.equal(r.notice, 'none');
  near(r.state.debts.find(d => d.from === '乙').amounts['日圓'], 600);
  await g.spend({ amount: 1000, currency: '台幣', pay: '刷卡', payer: '乙', share: ['乙', '丙'], item: '門票' });
  const owe = (await g.load()).debts.find(d => d.from === '丙');
  r = await g.give({ from: '丙', to: owe.to, amount: Math.round(owe.amounts['日圓']), method: '銀行轉帳', by: '丙' });
  assert.equal(r.notice, 'none');
  assert(!r.state.debts.some(d => d.from === '丙' && d.to === owe.to));
  const before = JSON.stringify((await g.load()).debts),
    x = { amount: 55.5, currency: '台幣', payer: '', share: ['甲', '丁'], item: '=1+1' };
  await g.spend(x);
  assert.equal(JSON.stringify((await g.load()).debts), before); // 當場結清不影響欠款
  assert.equal(g.sheet('分帳消費').get(4, 2), '=1+1');
  await g.post('webUndoExpense', 'u1', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x });
  assert.equal(g.sheet('分帳消費').lastRow, 3);
});

test('說好多出一點的人先多出，剩下的平分', async () => {
  const g = await openGroup(),
    all = [...'甲乙丙丁戊'],
    x = { amount: 32000, currency: '台幣', payer: '甲', share: all, extra: { 丁: tw(3000) }, item: '飯店' };
  fillNames(g, all);
  const owe = (s, n, c = '台幣') => s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts[c], 0);
  let r = await g.spend(x);
  assert.equal(r.each, 5800);
  near(owe(r.state, '丁'), 8800);
  near(owe(r.state, '乙'), 5800);
  near(owe(r.state, '丁', '日圓'), 44000);
  g.sheet('分帳設定').type(5, 1, '小丁');
  near(owe(await g.load(), '小丁'), 8800); // 改名字也會跟著改
  g.sheet('分帳設定').type(5, 1, '丁');
  await g.post('webUndoExpense', 'u2', { type: '餐飲', pay: '現金', date: '2027-02-21', ...x });
  assert.equal((await g.load()).debts.length, 0);
  r = await g.spend({ ...x, extra: { 丁: tw(3000), 丙: tw(1000) } });
  assert.equal(r.each, 5600);
  near(owe(r.state, '丙'), 6600);
  near(owe(r.state, '丁'), 8600);
  assert.equal(g.sheet('分帳消費').get(2, g.sheet('分帳消費').column('誰多出多少')), '丙 1000 台幣、丁 3000 台幣');
  r = await g.spend({ ...x, payer: '丁' });
  near(owe(r.state, '乙'), 11400); // 多出的人自己先付
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: tw(32001) } }), /超過總金額/);
  await assert.rejects(() => g.spend({ ...x, share: ['甲', '乙'] }), /名單裡/);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: 3000 } }), /太舊/);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: { amount: 1, currency: '披索' } } }), /對不上/);
  r = await fakeMixed();
  assert.equal(r.each, 5700);
  near(owe(r.state, '丁'), 6700);
  near(owe(r.state, '戊'), 8200);
  near(owe(r.state, '乙', '日圓'), 28500);
  await assert.rejects(() => g.spend({ ...x, extra: { 丁: tw(-5) } }), /大於 0/);
  const s = g.sheet('分帳消費'),
    at = h => s.column(h);
  s.type(2, at('誰多出多少'), '丁三千');
  await g.load();
  assert(g.sheet('分帳結果').texts.some(v => String(v).includes('分帳消費 第 2 列')));
});

test('開放訂單：各自認領付款和多出，都好了才分攤', async () => {
  const g = await openGroup(),
    all = [...'甲乙丙丁戊'];
  fillNames(g, all);
  const go = g.write;
  const x = { amount: 30000, share: all, item: '飯店', open: true, by: '甲', paid: jp(20000), flag: true };
  let r = await g.spend(x),
    o = r.state.orders[0];
  const ref = { row: o.row, item: o.item, date: o.date, amount: o.amount },
    pay = (name, amount, c = '日圓') => ({ name, amount, currency: c, pay: '現金', date: '2027-02-22' });
  assert(r.open);
  assert.equal(o.left, 10000);
  assert(o.open && o.flag);
  assert.equal(r.state.debts.length, 0);
  assert.equal(o.payer, '大家認領');
  assert(g.sheet('分帳結果').texts.some(v => String(v).includes('飯店（還差 10,000 日圓，多出待認領）')));
  await assert.rejects(() => g.spend(x), /已經有一筆/);
  await assert.rejects(() => go('webClaimPayment', ref, pay('乙', 10010)), /超過還差/);
  r = await go('webClaimPayment', ref, pay('乙', 4000));
  assert.equal(r.state.orders[0].left, 6000);
  r = await go('webClaimPayment', ref, pay('乙', 1200, '台幣'));
  assert.equal(r.state.orders[0].left, 0);
  assert(r.state.orders[0].open);
  assert.equal(r.state.debts.length, 0);
  await assert.rejects(() => go('webClaimPayment', ref, pay('丙', 1)), /付完/);
  await assert.rejects(() => go('webRemoveOrder', ref, '甲'), /別人認領/);
  r = await go('webClaimExtra', ref, { name: '丁', ...jp(3000), more: true });
  assert(r.state.orders[0].open);
  await assert.rejects(() => go('webDropExtra', ref, '乙'), /只有甲/);
  r = await go('webDropExtra', ref, '甲');
  assert(!r.state.orders[0].open);
  // 甲付 20,000、乙付 10,000，丁分擔 8,400，其他人 5,400
  const net = (s, who) => s.debts.reduce((t, d) => t + (d.to === who ? 1 : d.from === who ? -1 : 0) * d.amounts['日圓'], 0);
  near(net(r.state, '甲'), 14600);
  near(net(r.state, '乙'), 4600);
  near(net(r.state, '丁'), -8400);
  near(net(r.state, '戊'), -5400);
  await assert.rejects(() => go('webClaimExtra', ref, { name: '丙', ...jp(1) }), /沒有人要多出/);
  r = await go('webUndoExtra', ref, '丁');
  assert(r.state.orders[0].open);
  assert.equal(r.state.debts.length, 0);
  await go('webDropExtra', ref, '甲');
  o = (await g.load()).orders[0];
  r = await go(
    'webUndoPayment',
    ref,
    o.payments.find(p => p.amount === 4000)
  );
  assert.equal(r.state.orders[0].left, 4000);
  assert.equal(r.state.debts.length, 0);
  const s = g.sheet('分帳消費');
  s.type(ref.row, 2, '旅館');
  g.sheet('分帳設定').type(2, 1, '小甲');
  o = (await g.load()).orders[0];
  assert.equal(o.payments[0].name, '小甲');
  assert.equal(o.left, 4000);
  assert.equal(o.item, '旅館');
});

test('開放訂單：自己全付只標記多出、還沒付、拿回來改', async () => {
  const g = await openGroup(),
    both = ['小明', '小華'],
    ref = o => ({ row: o.row, item: o.item, date: o.date, amount: o.amount });
  let r = await g.spend({ amount: 1000, share: both, item: '房間', payer: '小明', flag: true });
  assert(r.open);
  assert.equal(r.state.debts.length, 0);
  assert.equal(r.state.orders[0].left, 0);
  r = await g.post('webClaimExtra', 'a', ref(r.state.orders[0]), { name: '小華', ...jp(200) });
  near(r.state.debts[0].amounts['日圓'], 600);
  r = await g.spend({ amount: 500, share: both, item: '船票', open: true, by: '小明', paid: jp(500) });
  assert(!r.open); // 其實付滿了
  r = await g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明' });
  assert(r.open);
  assert.equal(r.state.orders[1].left, 500);
  r = await g.post('webClaimPayment', 'b', ref(r.state.orders[1]), {
    name: '小明',
    amount: 100,
    currency: '日圓',
    pay: '刷卡',
    date: '2027-02-21'
  });
  r = await g.post('webRemoveOrder', 'c', ref(r.state.orders[1]), '小明');
  assert.equal(r.state.orders.length, 1);
  assert.equal(g.sheet('分帳付款').lastRow, 1);
  await assert.rejects(
    () => g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(510) }),
    /超過總金額/
  );
});

test('每一筆消費都會回傳，還沒分攤的有標記', async () => {
  const g = await openGroup(),
    both = ['小明', '小華'];
  await g.spend({ amount: 100, share: both, item: '水', payer: '小明' });
  await g.spend({ amount: 60, share: ['小華'], item: '茶', payer: '' });
  const s = (await g.spend({ amount: 500, share: both, item: '車票', open: true, by: '小明', paid: jp(100) })).state.spends;
  assert.deepEqual([...s.map(o => o.item + o.open)], ['水false', '茶false', '車票true']);
  assert.equal(s[0].rate, 0.2);
  assert.equal(s[2].payments[0].amount, 100);
  g.sheet('分帳消費').fill(5, [['2027/2/21', '沒填完', '餐飲', 500]]);
  assert.equal((await g.load()).spends.length, 3);
});

test('先結特定幾筆：剛好結清、只給一部分、取消', async () => {
  const g = await openGroup(),
    all = [...'甲乙丙'];
  fillNames(g, all);
  await g.spend({ amount: 3000, currency: '台幣', payer: '甲', share: all, item: '飯店', date: '2027-01-05' });
  await g.spend({ amount: 1000, payer: '甲', share: all, item: '拉麵、餃子' });
  const s = (await g.spend({ amount: 600, payer: '甲', share: all, item: '計程車' })).state;
  const left = (s, who) =>
    Object.fromEntries(s.owing.filter(l => l.from === who).map(l => [l.item, Math.round(l.left * 100) / 100]));
  const ref = n => s.owing.filter(l => l.from === '乙' && n.includes(l.item)).map(({ row, item, date }) => ({ row, item, date }));
  assert.deepEqual(left(s, '乙'), { 飯店: 1000, '拉麵、餃子': 333.33, 計程車: 200 });
  let r = await g.give({ from: '乙', to: '甲', amount: 533, items: ref(['拉麵、餃子', '計程車']) });
  assert.deepEqual([...r.done], ['拉麵、餃子', '計程車']);
  near(r.amount, 533.3333);
  assert.deepEqual(left(r.state, '乙'), { 飯店: 1000, '拉麵、餃子': 0, 計程車: 0 });
  assert.deepEqual(left(r.state, '丙'), left(s, '丙'));
  near(r.state.debts.find(d => d.from === '乙').amounts['台幣'], 1000);
  await assert.rejects(() => g.give({ from: '乙', to: '甲', amount: 1, items: ref(['計程車']) }), /已經結清/);
  await assert.rejects(() => g.ungive({ ...r.state.repays[0], by: '甲' }), /只有給錢的人/);
  assert.deepEqual(left((await g.ungive(r.state.repays[0])).state, '乙'), left(s, '乙'));
  // 用日圓給一部分：先結清計程車，飯店留著還差的
  r = await g.give({ from: '乙', to: '甲', amount: 2200, items: ref(['計程車']).concat(ref(['飯店'])) });
  assert.deepEqual([...r.done], ['計程車']);
  assert.deepEqual(left(r.state, '乙'), { 飯店: 600, '拉麵、餃子': 333.33, 計程車: 0 });
  // 沒有寫哪一筆，從最舊的開始扣
  r = await g.give({ from: '乙', to: '甲', amount: 500, currency: '台幣' });
  assert.deepEqual(left(r.state, '乙'), { 飯店: 100, '拉麵、餃子': 333.33, 計程車: 0 });
  // 給得比選的多，多的也從總欠款扣
  r = await g.give({ from: '乙', to: '甲', amount: 433, items: ref(['拉麵、餃子']) });
  assert.deepEqual(left(r.state, '乙'), { 飯店: 80.07, '拉麵、餃子': 0, 計程車: 0 });
  await assert.rejects(() => g.give({ from: '丙', to: '甲', amount: 5, by: '甲' }), /只能記自己/);
  // 改項目名稱，結清的還是結清
  const e = g.sheet('分帳消費');
  e.type(4, 2, '的士');
  assert.equal(left(await g.load(), '乙')['的士'], 0);
});

test('每一筆還沒結清的加起來，等於每個人的欠款', async () => {
  for (let k = 0; k < 30; k++) {
    const g = await openGroup(),
      all = [...'甲乙丙丁戊'],
      pick = a => a[Math.floor(Math.random() * a.length)],
      some = () =>
        all
          .filter(() => Math.random() < 0.7)
          .concat(all[0])
          .filter((n, i, a) => a.indexOf(n) === i);
    fillNames(g, all);
    let s;
    for (let i = 0; i < 6; i++)
      s = (
        await g.spend({
          amount: 500 + Math.floor(Math.random() * 9999),
          currency: pick(['日圓', '台幣']),
          payer: pick(all),
          share: some(),
          item: '第' + i,
          date: '2027-02-2' + i
        })
      ).state;
    for (let i = 0; i < 8; i++) {
      const l = pick(s.owing.filter(v => v.left));
      if (!l) break;
      const same = s.owing.filter(v => v.left && v.from === l.from && v.to === l.to),
        c = pick(['日圓', '台幣']);
      s = (
        await g.give({
          from: l.from,
          to: l.to,
          currency: c,
          amount: 1 + Math.floor(Math.random() * 2000),
          items: Math.random() < 0.7 ? same.slice(0, 2) : []
        })
      ).state;
      s.owing.forEach(v => assert(v.left >= 0 && v.left <= v.due + 0.01));
      all.forEach(n => {
        const value = v => (v.currency === '台幣' ? v.left : v.left * v.rate),
          sum = s.owing.filter(v => v.from === n).reduce((t, v) => t + value(v), 0),
          debt = s.debts.filter(d => d.from === n).reduce((t, d) => t + d.amounts['台幣'], 0);
        assert(sum <= debt + 0.6, n + ' 的每一筆加起來 ' + sum + ' 比欠款 ' + debt + ' 多');
      });
    }
  }
});

test('每天的行程，包含車站和時刻表', async () => {
  const g = await openGroup(),
    s = g.sheet('分帳行程'),
    blank = ['', '', '', '', '', '', ''];
  s.fill(2, [
    ['2027/2/22', '10:07', '本町 C16 (地鐵站)', '', '地鐵/捷運', 12, '中央線', '', '', ''],
    ['2027/2/21', '', '瀑布', ...blank],
    ['2027/2/22', '10:19', '大阪港 C11 (地鐵站)', '', '步行', 9, '', '', '', ''],
    ['2027/2/22', '10:28', '海遊館（休息）', 2, '', '', '要先買票', '商場', 'https://a.example', '']
  ]);
  g.sheet('時刻表').fill(2, [['2027/2/22', '本町 C16', '大阪港 C11', '中央線', '', 12, "'10:07 15|11:02", '', '']]);
  assert.equal(g.sheet('時刻表').hidden, true);
  const { plan, rides } = await g.load(),
    [a, b, c] = plan[1].steps;
  assert.deepEqual([...plan.map(d => d.date)], ['2027-02-21', '2027-02-22']);
  assert.deepEqual([a.label, a.name, a.kind, a.to, a.min], ['本町 C16 (地鐵站)', '本町 C16', 'via', '大阪港 C11', 12]);
  assert.deepEqual([b.to, c.stay, c.min, c.rest, c.rain, c.note], [undefined, 2, null, true, '商場', '要先買票']);
  assert.equal(
    JSON.stringify(rides),
    JSON.stringify([
      { date: '2027-02-22', from: '本町 C16', to: '大阪港 C11', line: '中央線', type: '', min: 12, times: '10:07 15|11:02' }
    ])
  );
});

test('原本是只有我的團，沿用裡面的行程分頁', async () => {
  const own = new FakeSheet('行程');
  own.fill(1, [
    [...HEADERS['分帳行程'], '網站代號', '網站備份'],
    ['2027/2/22', '10:28', '海遊館']
  ]);
  const g = await openGroup({ sheets: [own] });
  assert.equal(g.sheet('分帳行程'), null);
  assert.equal((await g.load()).plan[0].steps[0].label, '海遊館');
});

test('消費記在哪一站花的，只有付錢的人可以改', async () => {
  const g = await openGroup(),
    at = { item: '晚餐', date: '2027-02-21', amount: 1000 },
    stop = async () => (await g.load()).spends[0].stop;
  await g.spend({ amount: 1000, payer: '小明', share: ['小明', '小華'], stop: '瀑布' });
  assert.equal(await stop(), '瀑布');
  await assert.rejects(() => g.post('webSetStop', 's1', at, '商場', '小華'), /只有付錢的人/);
  await g.post('webSetStop', 's2', at, '商場', '小明');
  assert.equal(await stop(), '商場');
  await g.post('webSetStop', 's3', at, '', '小明');
  assert.equal(await stop(), '');
});

test('同一筆送兩次只記一次', async () => {
  const g = await openGroup(),
    x = {
      amount: 100,
      payer: '小明',
      share: ['小明', '小華'],
      type: '餐飲',
      pay: '現金',
      date: '2027-02-21',
      currency: '日圓',
      item: '水'
    };
  await g.post('webSaveExpense', 'same', x);
  await g.post('webSaveExpense', 'same', x);
  assert.equal(g.sheet('分帳消費').lastRow, 2);
});

test('隨機記帳：照結果還完，兩種幣別都歸零', async () => {
  for (let k = 0; k < 40; k++) {
    const g = await openGroup(),
      all = [...'甲乙丙丁戊己庚'].slice(0, 2 + (k % 6)),
      pick = a => a[Math.floor(Math.random() * a.length)];
    fillNames(g, all);
    for (let i = 0; i < 6; i++)
      await g.spend({
        amount: 1 + Math.floor(Math.random() * 9999),
        currency: pick(['日圓', '台幣']),
        pay: pick(['現金', '刷卡']),
        payer: pick(all),
        share: all
          .filter(() => Math.random() < 0.6)
          .concat(all[0])
          .filter((n, i, a) => a.indexOf(n) === i)
      });
    for (let i = 0; i < 20; i++) {
      const d = (await g.load()).debts[0];
      if (!d) break;
      const c = pick(['日圓', '台幣'].filter(n => d.amounts[n] > 0));
      await g.give({ from: d.from, to: d.to, currency: c, amount: d.amounts[c] });
    }
    assert.equal((await g.load()).debts.length, 0);
  }
});

test('改名字，之前的紀錄一起改', async () => {
  const g = await openGroup();
  await g.spend({ amount: 100, payer: '小明', share: ['小明', '小華'] });
  await g.give({ from: '小華', to: '小明', amount: 10 });
  const before = (await g.load()).debts[0].amounts['日圓'];
  g.sheet('分帳設定').type(3, 1, '王小華');
  const s = await g.load();
  assert.equal(s.debts[0].from, '王小華');
  near(s.debts[0].amounts['日圓'], before);
});

test('欄位換順序、多加欄位也找得到；改掉名稱會說清楚', async () => {
  const g = await openGroup(),
    s = g.sheet('分帳消費');
  s.rows[0].reverse();
  s.type(1, s.rows[0].length + 1, '我自己加的');
  near((await g.spend({ amount: 200, payer: '小明', share: ['小明', '小華'] })).state.debts[0].amounts['日圓'], 100);
  s.type(1, s.column('金額'), '多少錢');
  await assert.rejects(() => g.load(), /找不到「金額」/);
});

test('自己在試算表填的列，打開網站會補匯率；不完整的列會寫出來', async () => {
  const g = await openGroup(),
    s = g.sheet('分帳消費');
  s.fill(2, [['2027/2/21', '自己填的', '餐飲', 1000, '日圓', '刷卡', '', '', '小明', '小明、小華']]);
  near((await g.load()).debts[0].amounts['台幣'], 99);
  s.fill(3, [['2027/2/21', '沒填完', '餐飲', 500]]);
  await g.load();
  assert(g.sheet('分帳結果').texts.some(v => String(v).includes('分帳消費 第 3 列')));
});

test('國內旅行只有一種錢；銀行連不上時改用 Google 財經；自己填匯率', async () => {
  const g = await openGroup({ bankRows: null });
  assert.equal((await g.load()).rateNames['現金'], 'Google 財經');
  g.sheet('分帳設定').type(4, 5, '自己填');
  g.sheet('分帳設定').type(5, 5, 0.21);
  g.sheet('分帳設定').type(6, 5, 0.22);
  assert.equal((await g.load()).rates['刷卡'], 0.22);
  g.sheet('分帳設定').type(2, 5, '台幣（TWD）');
  const s = (await g.spend({ amount: 100, currency: '台幣', payer: '小明', share: ['小明', '小華'] })).state;
  assert.equal(s.currencies.length, 1);
  assert.deepEqual({ ...s.debts[0].amounts }, { 台幣: 50 });
});

test('沒有即期匯率的幣別，刷卡改用現金匯率', async () => {
  const g = await openGroup({ bankRows: [{ date: '2027-02-19', cash_sell: 8.4, spot_sell: 0 }] });
  g.sheet('分帳設定').type(2, 5, '馬來幣（MYR）');
  const s = await g.load();
  assert.equal(s.rates['刷卡'], 8.4);
  assert.equal(s.currencies[0].digits, 2);
});

test('沒有通行碼、金額不對、名字不對都會被擋', async () => {
  const g = await openGroup();
  await assert.rejects(() => g.call('x', 'webLoad'), /網址不能用/);
  await assert.rejects(() => g.spend({ amount: -5, payer: '小明', share: ['小明'] }), /大於 0/);
  await assert.rejects(() => g.spend({ amount: 5, payer: '別人', share: ['小明'] }), /對不上/);
});

test('允許通知的人會收到通知', async () => {
  const g = await openGroup(),
    e = crypto.createECDH('prime256v1');
  e.generateKeys();
  await g.post('webSavePhone', '小明', {
    endpoint: 'https://fcm.googleapis.com/fcm/send/x',
    keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') }
  });
  assert.equal((await g.give({ from: '小華', to: '小明', amount: 100, by: '小華' })).notice, 'sent');
  assert(g.sent.some(({ url }) => url === 'https://fcm.googleapis.com/fcm/send/x'));
});
