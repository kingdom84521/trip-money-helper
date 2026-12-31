/**
 * 用改版前的程式（commit 0a33dd8）算出標準答案，存成 answers.json。新的程式要跟它一模一樣，才代表改版沒有改到原本的行為。
 * 平常不用跑。要重新產生：node tests/golden/record.js
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import vm from 'node:vm';

const LEGACY_COMMIT = '0a33dd8';
const FILES = ['app.js', 'google.js', 'clock.js', 'look.js', 'solo.js', 'pace.js', 'day.js', 'buy.js', 'photo.js', 'sheets.js'];
const CASES = 60;
const SEED = 20261231;
const TODAY = '2027-02-23';

function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const pick = list => list[int(0, list.length - 1)];
  const chance = p => next() < p;
  return { int, pick, chance, some: list => list.filter(() => chance(0.6)) };
}

function loadLegacy() {
  const memory = {};
  const inert = () =>
    new Proxy(function () {}, {
      get: (_, key) => (key === Symbol.toPrimitive ? () => '' : inert()),
      apply: () => inert(),
      construct: () => inert()
    });
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : ['2027-02-23T10:12:00']));
    }
  }
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    TextEncoder,
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    addEventListener: () => {},
    document: { addEventListener: () => {}, createElement: inert, querySelector: () => null },
    navigator: { userAgent: '', onLine: true },
    location: { origin: '', pathname: '/', search: '', hash: '' },
    history: {},
    Date: FixedDate,
    localStorage: {
      getItem: key => memory[key] ?? null,
      setItem: (key, value) => {
        memory[key] = value;
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.matchMedia = () => ({ matches: false });
  vm.createContext(sandbox);
  const source = FILES.map(file => execFileSync('git', ['show', `${LEGACY_COMMIT}:${file}`], { encoding: 'utf8' }))
    .join('\n')
    .replace(/^(const|let) /gm, 'var ');
  vm.runInContext(
    source +
      `
    globalThis.run = ({ world, today }) => {
      trip = world.trip; me = trip.me; data = structured(world.state); records = structured(world.records); buys = structured(world.purchases).map(settleWish); done = { [trip.id]: { '${TODAY}': world.marks } };
      const steps = pointsOf('${TODAY}');
      return structured({
        entries: entries(), spent: spent(), shops: shops(), purchases: buys, buyers: buyers(), refunds: records.map(refundOf),
        schedule: [null, world.now].map(now => pace('${TODAY}', steps, world.marks, now)),
        steps, stops: [false, true].map(on => { following = on ? '${TODAY}' : ''; const real = nowMin; const key = withNow(world.now, () => stopNow('${TODAY}')); following = ''; return key; }),
        sheets: Object.fromEntries(PAGES({ ...trip, solo: false }).map(page => [page.title, page.lines()])),
        chosen: buys.filter(b => b.kind === 'item').map(b => (b.wishes || [b]).map((_, i) => { const kept = buys; let result = null; putBuyTrap = next => { result = next; }; chooseWish(b, i); putBuyTrap = null; buys = kept; return result; }))
      });
    };
    var clock = 0; nowMin = () => clock; var putBuyTrap = null;
    putBuy = b => { settleWish(b); buys = buys.filter(x => x.id !== b.id).concat(b); if (putBuyTrap) putBuyTrap(structured(b)); };
    moving = work => work(); draw = () => {}; offerUndo = () => {}; saveBuys = () => {};
  `
        .replaceAll('structured(', '((v) => JSON.parse(JSON.stringify(v)))(')
        .replace(
          "const real = nowMin; const key = withNow(world.now, () => stopNow('" + TODAY + "'));",
          `clock = world.now; const key = stopNow('${TODAY}');`
        ),
    sandbox
  );
  return sandbox;
}

const NAMES = ['阿德', '小美', '小明', '阿凱'];
const ITEMS = ['拉麵', '計程車', '門票', '藥妝', '飯店'];
const STOPS = ['飯店', '黑門市場', '道頓堀', ''];
const DATES = ['2027-02-21', '2027-02-22', TODAY];
const CURRENCIES = ['日圓', '台幣'];

function randomWorld(random) {
  const { int, pick, chance, some } = random;
  const typed = n => n.toLocaleString('en-US');
  const members = NAMES.slice(0, int(2, 4));
  const money = () => ({ amount: int(1, 30000), currency: pick(CURRENCIES) });
  const orders = Array.from({ length: int(0, 6) }, (_, i) => {
    const share = some(members)
      .concat(members[0])
      .filter((n, k, all) => all.indexOf(n) === k);
    const payer = pick([...members, '大家認領', '']);
    return {
      row: i + 5,
      date: pick(DATES),
      item: pick(ITEMS),
      type: '餐飲',
      ...money(),
      pay: pick(['現金', '刷卡']),
      rate: 0.2 + int(0, 30) / 1000,
      payer,
      share,
      extra: chance(0.3) ? { [pick(share)]: { amount: int(1, 300), currency: pick(CURRENCIES) } } : {},
      stop: pick(STOPS),
      open: chance(0.3),
      payments: payer === '大家認領' ? some(members).map(name => ({ name, ...money(), date: TODAY, pay: '現金' })) : []
    };
  });
  const records = Array.from({ length: int(0, 7) }, (_, i) => {
    const order = orders.length && chance(0.4) ? pick(orders) : null,
      split = Boolean(order) || chance(0.3),
      basis = order || { ...money(), item: pick([...ITEMS, '']), date: pick(DATES) };
    return {
      id: 'r' + i,
      trip: 't',
      amount: typed(basis.amount),
      currency: basis.currency,
      item: basis.item,
      type: pick(['餐飲', '購物', '']),
      pay: pick(['現金', '刷卡']),
      date: basis.date,
      rate: pick([0, 0.21, 0.215]),
      out: '日圓',
      split,
      share: split ? some(members).concat(members[0]) : [members[0]],
      paid: split ? pick(['全部', '一部分', '還沒付']) : '全部',
      mine: typed(int(1, 5000)),
      mineCurrency: pick(['', ...CURRENCIES]),
      settled: split && chance(0.2),
      refund: chance(0.5),
      store: pick(['松本清', '大丸', '']),
      tax: pick(['10%', '8%', '兩種都有']),
      low: typed(int(0, 3000)),
      fee: String(int(0, 5)),
      feeUnit: pick(['%', '日圓']),
      customs: chance(0.4),
      ...(chance(0.3) && { got: int(0, 900) }),
      stop: pick(STOPS),
      at: 1,
      opened: order
        ? { trip: 't', item: order.item, date: order.date, amount: order.amount, payer: order.payer, open: order.open }
        : null
    };
  });
  const wish = i => ({
    id: 'w' + i,
    name: pick(['餅乾', '果醬', '茶葉']),
    price: typed(int(0, 5000)),
    qty: String(int(1, 4)),
    amount: '',
    currency: pick(CURRENCIES),
    photos: chance(0.2) ? [{ id: 'p' + i, file: 'f' + i }] : [],
    ...(chance(0.3) && { out: true })
  });
  const items = Array.from({ length: int(0, 5) }, (_, i) => ({
    ...wish(i),
    out: undefined,
    id: 'b' + i,
    trip: 't',
    kind: 'item',
    who: pick(['小華', '小明', '媽媽']),
    real: chance(0.4) ? typed(int(1, 9000)) : '',
    realCurrency: pick(CURRENCIES),
    rate: pick([0, 0.21]),
    date: pick([...DATES, '']),
    stop: pick(STOPS),
    at: 1,
    ...(chance(0.5) && { wishes: Array.from({ length: int(2, 4) }, (_, k) => wish(k)) })
  }));
  const others = [
    chance(0.5) && {
      id: 'fee',
      trip: 't',
      kind: 'fee',
      name: '宅配',
      amount: typed(int(1, 4000)),
      currency: pick(CURRENCIES),
      who: pick(['', '小華']),
      at: 1
    },
    chance(0.5) && {
      id: 'rule',
      trip: 't',
      kind: 'rule',
      who: '小華',
      how: pick(['pct', 'each']),
      pct: '10',
      low: typed(int(0, 300)),
      lowCurrency: pick(CURRENCIES),
      each: typed(int(0, 300)),
      eachCurrency: pick(CURRENCIES),
      rate: 0.21,
      at: 1
    },
    chance(0.4) && {
      id: 'got',
      trip: 't',
      kind: 'got',
      who: '小華',
      amount: typed(int(1, 9000)),
      currency: pick(CURRENCIES),
      rate: 0.21,
      date: TODAY,
      at: 1
    }
  ].filter(Boolean);
  const names = ['飯店', '本町 M18 (地鐵站)', '難波 M20 (地鐵站)', '黑門市場', '道頓堀', '咖啡（休息）', '飯店'].slice(
    0,
    int(1, 7)
  );
  let clock = 540;
  const steps = names.map((label, i) => {
    const via = /站\)$/.test(label),
      step = {
        time: chance(0.85) ? String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0') : '',
        label,
        name: label.replace(/ \(.*/, ''),
        kind: via ? 'via' : i ? 'stop' : 'home',
        stay: via ? 0 : pick([0.5, 1, 2]),
        min: chance(0.85) ? int(3, 30) : null,
        ...(/休息/.test(label) && { rest: true }),
        ...(label.startsWith('本町') && { to: '難波 M20' })
      };
    clock += step.stay * 60 + (step.min || 10);
    return step;
  });
  const marks = Object.fromEntries(
    steps
      .slice(0, int(0, 2))
      .map((step, i) => [step.label, String(9 + i).padStart(2, '0') + ':' + String(int(0, 59)).padStart(2, '0')])
  );
  return {
    trip: { id: 't', key: 'k', me: members[0], title: '測試團' },
    now: int(500, 1000),
    marks,
    records,
    purchases: [...items, ...others],
    state: {
      title: '測試團',
      names: members,
      types: ['餐飲', '購物'],
      methods: ['現金'],
      currencies: [
        { name: '日圓', unit: '日圓', digits: 0 },
        { name: '台幣', unit: '元', digits: 0 }
      ],
      rates: { 現金: 0.21, 刷卡: 0.215 },
      rateNames: {},
      debts: [],
      orders: [],
      spends: orders,
      plan: [{ date: TODAY, steps }],
      rides: [
        {
          date: TODAY,
          from: '本町 M18',
          to: '難波 M20',
          line: '御堂筋線',
          type: '普通',
          min: 5,
          times: '9:03 07 11 40|10:00 05 30|11:15'
        }
      ]
    }
  };
}

const legacy = loadLegacy();
const random = createRandom(SEED);
const answers = Array.from({ length: CASES }, () => {
  const world = randomWorld(random);
  return { world, expected: JSON.parse(JSON.stringify(legacy.run({ world }))) };
});
writeFileSync(new URL('./answers.json', import.meta.url), JSON.stringify(answers));
console.log(`存了 ${answers.length} 組答案。`);
