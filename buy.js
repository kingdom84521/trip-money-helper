// 代購：幫別人買的東西和運費。委託的人不用在團裡，也不會算進大家的分帳。只有自己看得到，存在這支手機並同步到自己的試算表。
// 三種紀錄，用 kind 分：
//   item 要買的東西 { who, name, price 單價, qty 幾個, amount 預期小計（單價乘數量，程式算的）, photos 圖片（見 photo.js）, currency, real 實際花費, realCurrency, date, stop }
//        有志願序的多一個 wishes: [{ id, name, price, qty, amount, currency, photos, out 沒有賣 }]，name、qty、amount、photos 是現在輪到的那一個（見 settleWish）
//   fee  運費 { name, amount, currency, who }，who 是空的就是所有代購的人一起分
//   got  收到的錢 { who, amount, currency, date }
//   rule 代購費怎麼收，一個人一筆，沒有就是不收 { who, how: 'pct' 或 'each', pct, low 每件最低, lowCurrency, each 每件多少, eachCurrency }
let buys = parsed('split_buys', []),
  buyAt = null,
  ruleAt = null,
  itemAt = '',
  buyerAt = '';
const buysHere = () => buys.filter(b => b.trip === trip.id);
const itemsHere = () => buysHere().filter(b => b.kind === 'item');
const saveBuys = () => store.set('split_buys', JSON.stringify(buys));
// 輪到第一個還沒被劃掉的志願。都沒有賣就是 none，不用買也不用收錢
const WISH = i => '第' + '一二三四五六七八九'[i] + '志願';
const nowWish = b => (b.wishes || []).findIndex(w => !w.out);
const countOf = b => Number((/\d+/.exec(b.qty) || [1])[0]) || 1;
const howMany = b => (countOf(b) > 1 ? ' ×' + countOf(b) : '');
function multiply(w) {
  const round = n => typed(String(Math.round(n * 100) / 100));
  if (w.price === undefined)
    Object.assign(w, { price: num(w.amount) ? round(num(w.amount) / countOf(w)) : '', qty: String(countOf(w)) }); // 以前是直接填小計
  w.amount = num(w.price) ? round(num(w.price) * countOf(w)) : '';
}
function settleWish(b) {
  delete b.none;
  if (b.kind !== 'item') return b;
  if (!b.wishes) {
    multiply(b);
    return b.out ? Object.assign(b, { none: true, real: '', amount: '' }) : b;
  }
  b.wishes.forEach(multiply);
  const at = nowWish(b),
    w = b.wishes[Math.max(0, at)];
  Object.assign(b, {
    name: w.name,
    price: w.price,
    qty: w.qty,
    amount: at < 0 ? '' : w.amount,
    currency: w.currency,
    photos: w.photos || []
  });
  if (at < 0) Object.assign(b, { none: true, real: '' });
  return b;
}
const toBuy = b => !num(b.real) && !b.none;
// 清單上只寫第幾志願，其他的點進去看
const wishText = b => (b.wishes && !b.none ? WISH(nowWish(b)) : '');
const holdHint = list => (list.some(b => toBuy(b) && b.wishes) ? '（長按換志願）' : list.some(toBuy) ? '（沒有賣就長按）' : '');
// 勾「沒有賣」，或是取消。i 是第幾個志願
function skipWish(b, i, on) {
  const next = JSON.parse(JSON.stringify(b));
  (next.wishes ? next.wishes[i] : next).out = on;
  putBuy(next);
}
// 長按：正在買的那一個就捨棄，換下一個；其他的就換成買它，排在它前面的都不要了
function chooseWish(b, i) {
  if (num(b.real)) return;
  const list = x => x.wishes || [x],
    was = list(b).map(w => Boolean(w.out)),
    giveUp = b.wishes ? i === nowWish(b) : !b.out;
  const set = outs =>
    moving(() => {
      const next = JSON.parse(JSON.stringify(buys.find(x => x.id === b.id) || b));
      list(next).forEach((w, k) => {
        w.out = Boolean(outs[k]);
      });
      putBuy(next);
      draw(true);
    });
  set(was.map((out, k) => (k === i ? giveUp : out || (!giveUp && k < i))));
  const now = buys.find(x => x.id === b.id);
  offerUndo(
    now.none ? (now.wishes ? '都沒有賣，不用買了' : '沒有賣，不用買了') : now.wishes ? '改買' + WISH(nowWish(now)) : '還是要買',
    () => set(was)
  );
}
// 清單上的代購：按一下打開，長按換志願
const pressBuy = (b, i = Math.max(0, nowWish(b))) => ({
  'data-move': b.id + ':' + (b.wishes ? b.wishes[i].id : 0),
  ...pressable(
    () => openItem(b),
    () => chooseWish(b, i)
  )
});
// 現在要買的那一個下面，用小一點的列出其他志願。買到了就不用看
const otherWishes = b =>
  !b.wishes || num(b.real)
    ? []
    : b.wishes
        .map(
          (w, i) =>
            i !== Math.max(0, nowWish(b)) &&
            h(
              'button',
              { type: 'button', class: 'row done-order wish' + (w.out ? ' gone' : ''), ...pressBuy(b, i) },
              thumb(w),
              h('span', {}, h('b', {}, w.name + howMany(w)), h('span', { class: 'muted' }, WISH(i) + (w.out ? '，沒有賣' : ''))),
              num(w.amount) > 0 && h('b', { class: 'amount' }, money(num(w.amount), w.currency))
            )
        )
        .filter(Boolean);
const nextWish = b => (b.wishes || []).slice(nowWish(b) + 1).find(w => !w.out);
function putBuy(b) {
  settleWish(b);
  b.at = Date.now();
  buys = buys.filter(x => x.id !== b.id).concat(b);
  saveBuys();
}
function dropBuy(id) {
  dropPhotos(photosOf(buys.find(x => x.id === id) || {}));
  buys = buys.filter(x => x.id !== id);
  saveBuys();
  link.removed = (link.removed || []).concat(id);
  saveLink();
}

// 有填實際花費就用實際的，還沒填就用預期的
const itemCost = b =>
  num(b.real) ? local(num(b.real), b.realCurrency || b.currency, b.rate) : local(num(b.amount), b.currency, b.rate);
// 買的時候看的：填什麼幣別就寫什麼幣別，不換算，也不受「用哪一個幣別看」影響
const itemMoney = b => (num(b.real) ? money(num(b.real), b.realCurrency || b.currency) : money(num(b.amount), b.currency));
const expectText = list =>
  sumText(list.reduce((sum, b) => ({ ...sum, [b.currency]: (sum[b.currency] || 0) + num(b.amount) }), {}));
// 收錢的時候看的：都先換成當地的錢再加，用代購這邊選的幣別看。還沒有匯率就只能看當地的
const seeLocal = n =>
  seeIn('buy') !== foreign() && data.rates['現金'] ? [n * data.rates['現金'], seeIn('buy')] : [n, foreign()];
const localMoney = n => money(...seeLocal(n));
const bigLocal = n => {
  const [v, c] = seeLocal(n);
  return h('div', { class: 'sum' }, h('p', { class: 'big' }, fmt(v, c), h('small', {}, unit(c))), seeCoin('buy'));
};
const feeCost = b => local(num(b.amount), b.currency, b.rate);
// 代購費：每一件收多少。照實際花費算，還沒買就用預期的；沒有賣的不收，運費不算
const ruleOf = who => buysHere().find(b => b.kind === 'rule' && b.who === who);
function chargeEach(rule, b) {
  if (!rule || b.none) return 0;
  if (rule.how === 'each') return local(num(rule.each), rule.eachCurrency, rule.rate);
  return Math.max(((itemCost(b) / countOf(b)) * num(rule.pct)) / 100, local(num(rule.low), rule.lowCurrency, rule.rate));
}
const chargeOf = (rule, own) => own.reduce((t, b) => t + chargeEach(rule, b) * countOf(b), 0);
const ruleText = rule =>
  !rule ? '不收' : rule.how === 'each' ? '每件 ' + money(num(rule.each), rule.eachCurrency) : '東西的 ' + num(rule.pct) + '%';
// 每個人要收多少。運費照東西的金額比例分，都還沒有金額就平均分
function buyers() {
  const all = buysHere(),
    items = all.filter(b => b.kind === 'item'),
    fees = all.filter(b => b.kind === 'fee');
  const names = [
      ...new Set(
        items
          .concat(fees)
          .map(b => b.who)
          .filter(Boolean)
      )
    ],
    buying = [...new Set(items.filter(b => !b.none).map(b => b.who))];
  const sum = list => list.reduce((t, b) => t + itemCost(b), 0),
    whole = sum(items);
  return names.map(who => {
    const own = items.filter(b => b.who === who),
      goods = sum(own),
      part = !buying.includes(who) ? 0 : whole ? goods / whole : 1 / buying.length;
    const shared = fees
      .map(f => ({ f, part: f.who ? (f.who === who ? 1 : 0) : part }))
      .filter(x => x.part)
      .map(x => ({ ...x, cost: feeCost(x.f) * x.part }));
    const got = all.filter(b => b.kind === 'got' && b.who === who),
      rule = ruleOf(who),
      charge = chargeOf(rule, own),
      total = goods + charge + shared.reduce((t, x) => t + x.cost, 0);
    return {
      who,
      own,
      goods,
      rule,
      charge,
      fees: shared,
      total,
      got,
      left: total - got.reduce((t, b) => t + local(num(b.amount), b.currency, b.rate), 0)
    };
  });
}
const settledUp = p => p.got.length > 0 && Math.abs(p.left) <= tiny(foreign()) * 2;
const homeToo = n => (data.currencies.length > 1 && data.rates['現金'] ? money(n * data.rates['現金'], home()) : '');

function buyView() {
  const people = buyers(),
    items = itemsHere(),
    fees = buysHere().filter(b => b.kind === 'fee'),
    left = people.reduce((t, p) => t + Math.max(0, p.left), 0);
  const goods = items.reduce((t, b) => t + itemCost(b), 0),
    cost = fees.reduce((t, b) => t + feeCost(b), 0);
  const row = (name, sub, right, press, shot) =>
    h(
      'button',
      { type: 'button', class: 'row done-order', ...(typeof press === 'function' ? { onclick: press } : press) },
      shot,
      h('span', {}, h('b', {}, name), sub && h('span', { class: 'muted' }, sub)),
      right
    );
  const state = b =>
    num(b.real)
      ? h('span', { class: 'tag calm' }, '花了 ' + money(num(b.real), b.realCurrency || b.currency))
      : h('span', { class: 'tag' + (b.none ? ' calm' : '') }, b.none ? '都沒有賣' : '還沒買');
  const about = p => {
    const wait = p.own.filter(toBuy).length;
    return !p.own.length
      ? '只有運費'
      : p.own.length +
          ' 樣，' +
          (wait ? (wait === p.own.length ? '還沒買' : wait + ' 樣還沒買') : p.own.every(b => b.none) ? '都沒有賣' : '都買了');
  };
  return [
    tripHead('buy'),
    h(
      'section',
      { class: 'card keep' },
      h('p', {}, '要跟大家收'),
      bigLocal(left),
      h(
        'p',
        { class: 'soft' },
        '商品 ' +
          localMoney(goods) +
          '，運費 ' +
          localMoney(cost) +
          '，代購費 ' +
          localMoney(people.reduce((t, p) => t + p.charge, 0))
      )
    ),
    h(
      'main',
      {},
      errorBox(),
      notice && h('p', { class: 'note' }, notice),
      people.length > 0 &&
        field(
          '要收錢的人',
          people.map(p =>
            row(
              p.who,
              about(p),
              settledUp(p) ? h('span', { class: 'tag calm' }, '收到了') : h('b', { class: 'amount' }, localMoney(p.left)),
              () => {
                buyerAt = p.who;
                solo('buyer');
              }
            )
          )
        ),
      items.length > 0 &&
        field(
          '要買的東西' + holdHint(items),
          items.map(b => [
            row(
              b.name + howMany(b),
              [b.who, b.date && shortDay(b.date), wishText(b)].filter(Boolean).join('，'),
              state(b),
              pressBuy(b),
              thumb(b)
            ),
            ...otherWishes(b)
          ])
        ),
      fees.length > 0 &&
        field(
          '運費',
          fees.map(b =>
            row(
              b.name,
              b.who ? '算在' + b.who + '身上' : '所有代購的人一起分',
              h('b', { class: 'amount' }, money(num(b.amount), b.currency)),
              () => openBuy(b)
            )
          )
        )
    ),
    h(
      'footer',
      {},
      h('button', { type: 'button', class: 'half back', onclick: () => openFee() }, '加運費'),
      h('button', { type: 'button', class: 'go half', onclick: () => openBuy(null) }, '加一樣代購')
    )
  ];
}

// ----- 跟一個人收多少 -----
function buyerView() {
  const p = buyers().find(x => x.who === buyerAt);
  if (!p)
    return [
      h('header', {}, h('h1', {}, buyerAt), backLink()),
      h('main', {}, h('p', { class: 'note' }, '已經沒有要跟' + buyerAt + '收的錢了。'))
    ];
  const line = (name, sub, right, onclick, shot) =>
    h(
      onclick ? 'button' : 'div',
      { class: 'line', ...(onclick && { type: 'button', onclick }) },
      shot,
      h('span', {}, h('b', {}, name), sub && h('span', { class: 'muted' }, sub)),
      h('b', { class: 'amount' }, right)
    );
  const done = settledUp(p);
  return [
    h('header', {}, h('h1', {}, p.who), backLink()),
    h(
      'section',
      { class: 'card keep' },
      h('p', {}, done ? '已經跟' + p.who + '收了' : '要跟' + p.who + '收'),
      bigLocal(done ? p.total : p.left),
      done
        ? h(
            'button',
            {
              type: 'button',
              class: 'outline',
              onclick: () => {
                p.got.forEach(b => dropBuy(b.id));
                draw(true);
              }
            },
            '還沒收到'
          )
        : p.left > tiny(foreign()) &&
            h(
              'button',
              {
                type: 'button',
                class: 'white',
                onclick: () => {
                  putBuy({
                    id: newId(),
                    trip: trip.id,
                    kind: 'got',
                    who: p.who,
                    amount: String(Math.round(p.left * 100) / 100),
                    currency: foreign(),
                    date: today(),
                    rate: data.rates['現金'] || 0
                  });
                  renew();
                  draw(true);
                }
              },
              '收到錢了'
            )
    ),
    h(
      'main',
      {},
      notice && h('p', { class: 'note' }, notice),
      p.own.length > 0 &&
        h(
          'section',
          { class: 'box' },
          h('h2', {}, '東西'),
          p.own.map(b =>
            line(
              b.name + howMany(b),
              [b.none ? '都沒有賣' : toBuy(b) && '還沒買', wishText(b)].filter(Boolean).join('，'),
              localMoney(itemCost(b)),
              () => openItem(b),
              thumb(b)
            )
          )
        ),
      p.fees.length > 0 &&
        h(
          'section',
          { class: 'box' },
          h('h2', {}, '運費'),
          p.fees.map(x =>
            line(
              x.f.name,
              x.part === 1 ? '' : money(num(x.f.amount), x.f.currency) + '的 ' + Math.round(x.part * 100) + '%',
              localMoney(x.cost),
              () => openBuy(x.f)
            )
          )
        ),
      p.own.length > 0 &&
        h(
          'button',
          { type: 'button', class: 'box', onclick: () => openRule(p.who) },
          h('h2', {}, '代購費'),
          h('span', { class: 'line' }, h('b', {}, ruleText(p.rule)), h('b', { class: 'amount' }, localMoney(p.charge)))
        ),
      !done && p.got.length > 0 && h('section', { class: 'box' }, line('已經收到', '', localMoney(p.total - p.left))),
      h('button', { type: 'button', class: 'small wide', onclick: () => tell(p) }, '傳明細給' + p.who)
    )
  ];
}
async function tell(p) {
  const out = n => money(n, foreign()); // 明細固定寫當地的錢，最後再寫大約多少
  const text = ['幫你買的東西：']
    .concat(
      p.own.map(
        b =>
          b.name +
          howMany(b) +
          '：' +
          (b.none
            ? '都沒有賣，沒有買'
            : out(itemCost(b)) +
              (toBuy(b) ? '（還沒買，先用預期的金額' + (nextWish(b) ? '，沒有就買' + nextWish(b).name : '') + '）' : ''))
      ),
      p.fees.map(x => x.f.name + '：' + out(x.cost)),
      p.charge > 0 ? '代購費（' + ruleText(p.rule) + '）：' + out(p.charge) : [],
      '總共 ' + out(p.total) + (homeToo(p.total) ? '，大約 ' + homeToo(p.total) : '') + '。'
    )
    .join('\n');
  try {
    if (navigator.share) return await navigator.share({ text });
    await navigator.clipboard.writeText(text);
    notice = '已經複製明細。';
  } catch (e) {
    if (e.name === 'AbortError') return;
    notice = text;
  }
  draw(true);
}

// ----- 代購費怎麼收：每個人各自設定 -----
function openRule(who) {
  const old = ruleOf(who),
    cur = data.rates['現金'] ? home() : foreign(); // 沒有匯率就不能用台幣算
  ruleAt = {
    id: newId(),
    trip: trip.id,
    kind: 'rule',
    who,
    how: 'none',
    pct: '10',
    low: '',
    lowCurrency: cur,
    each: '',
    eachCurrency: cur,
    rate: data.rates['現金'] || 0,
    ...old
  };
  into('rule');
}
function ruleView() {
  const f = ruleAt,
    own = itemsHere().filter(b => b.who === f.who && !b.none),
    rule = () => (f.how === 'none' ? null : f);
  const card = h('section', { class: 'card keep' }),
    list = h('section', { class: 'box' });
  const refresh = () => {
    card.replaceChildren(h('p', {}, '代購費'), bigLocal(chargeOf(rule(), own)));
    list.replaceChildren(
      h('h2', {}, '算出來'),
      ...own.map(b =>
        h(
          'div',
          { class: 'line' },
          h(
            'span',
            {},
            h('b', {}, b.name + howMany(b)),
            h('span', { class: 'muted' }, '每件 ' + localMoney(chargeEach(rule(), b)))
          ),
          h('b', { class: 'amount' }, localMoney(chargeEach(rule(), b) * countOf(b)))
        )
      )
    );
  };
  const amount = (label, key) =>
    smallAmount(
      label,
      f[key],
      f[key + 'Currency'],
      v => {
        f[key] = v;
        refresh();
      },
      c => {
        if (c !== f[key + 'Currency']) {
          f[key] = num(f[key]) ? byRate(num(f[key]), c, PAYS[0]) : '';
          f[key + 'Currency'] = c;
        }
      }
    );
  const pct = h('input', { id: 'pct', class: 'text', inputmode: 'decimal', autocomplete: 'off', value: f.pct });
  pct.addEventListener('input', () => {
    f.pct = pct.value;
    quick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === num(f.pct) + '%')));
    refresh();
  });
  const quick = chips(
    ['5%', '10%', '15%'],
    num(f.pct) + '%',
    v => {
      f.pct = v.slice(0, -1);
    },
    3
  );
  const HOW = { 不收: 'none', '抽 %': 'pct', 每件定額: 'each' };
  const low = amount('每件最低收多少', 'low');
  low.querySelector('input').placeholder = '沒有最低';
  refresh();
  return [
    h('header', {}, h('h1', { class: 'title' }, f.who + '的代購費'), backLink()),
    card,
    h(
      'main',
      {},
      errorBox(),
      field(
        '怎麼收',
        chips(
          Object.keys(HOW),
          Object.keys(HOW).find(k => HOW[k] === f.how),
          v => {
            f.how = HOW[v];
            error = '';
          },
          3,
          true
        )
      ),
      f.how === 'pct' && [
        h('div', { class: 'field' }, h('label', { for: 'pct' }, '東西的幾 %'), h('div', { class: 'percent' }, pct, quick)),
        field('每件最低收多少', low)
      ],
      f.how === 'each' && field('每件收多少', amount('每件收多少', 'each')),
      f.how !== 'none' && list
    ),
    h(
      'footer',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'go half',
          disabled: busy,
          onclick: () => {
            error = f.how === 'pct' && !num(f.pct) ? '請填幾 %。' : f.how === 'each' && !num(f.each) ? '請填每件收多少。' : '';
            if (error) {
              draw(true);
              return;
            }
            if (f.how !== 'none') putBuy({ ...f, rate: data.rates['現金'] || f.rate });
            else if (ruleOf(f.who)) dropBuy(f.id);
            renew();
            leave();
          }
        },
        '記下來'
      )
    )
  ];
}

// ----- 看一樣代購：在店裡只要勾「沒有賣」、按「買了」，金額不一樣就直接改數字，其他的要按編輯 -----
function openItem(b) {
  itemAt = b.id;
  into('item');
}
// 實際花了多少。先放預期的金額，不一樣就直接改；買了以後改數字會馬上存。幣別照填好的，不換算
function payCard(b) {
  if (b.none) return wishCard(b);
  const bought = num(b.real),
    c = bought ? b.realCurrency || b.currency : b.currency;
  const input = h('input', {
    'aria-label': bought ? '實際花費' : '花了多少',
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '0',
    value: fmtInput(bought || num(b.amount))
  });
  const save = real => {
    putBuy({ ...buys.find(x => x.id === b.id), real, realCurrency: c, rate: data.rates['現金'] || b.rate || 0 });
    renew();
  };
  input.addEventListener('input', () => {
    if (input.selectionStart === input.value.length) input.value = typed(input.value);
  });
  input.addEventListener('change', () => {
    if (!bought) return;
    if (num(input.value)) save(typed(input.value));
    else input.value = typed(String(buys.find(x => x.id === b.id).real));
  });
  return [
    bought ? h('p', {}, '買了：' + b.name) : wishCard(b)[0],
    h('div', { class: 'sum pay' }, input, h('span', {}, unit(c).trim())),
    bought
      ? h(
          'button',
          {
            type: 'button',
            class: 'outline',
            onclick: () => {
              save('');
              draw(true);
            }
          },
          '還沒買'
        )
      : [
          h('p', { class: 'soft' }, '金額不一樣就直接改'),
          h(
            'button',
            {
              type: 'button',
              class: 'white',
              onclick: () => {
                if (!num(input.value)) {
                  input.focus();
                  return;
                }
                save(typed(input.value));
                draw(true);
              }
            },
            '買了'
          )
        ]
  ];
}
const fmtInput = n => (n ? typed(String(n)) : '');
function itemView() {
  const b = buys.find(x => x.id === itemAt);
  if (!b)
    return [h('header', {}, h('h1', {}, '代購'), backLink()), h('main', {}, h('p', { class: 'note' }, '這一樣已經刪掉了。'))];
  const bought = num(b.real),
    now = nowWish(b);
  const main = Math.max(0, now),
    small = i => b.wishes && i !== main;
  const box = (w, i) =>
    h(
      'section',
      { class: 'box' + (small(i) ? ' wish' + (w.out ? ' gone' : '') : b.wishes ? ' chosen' : '') },
      h(
        'div',
        { class: 'line' },
        h('h2', {}, b.wishes ? WISH(i) : '要買的'),
        !bought &&
          check('沒有賣', Boolean(w.out), on => {
            skipWish(b, i, on);
            renew();
          })
      ),
      h(
        'div',
        { class: 'line' },
        h('b', {}, w.name + howMany(w)),
        num(w.price) > 0 && h('b', { class: 'amount' }, money(num(w.price) * countOf(w), w.currency))
      ),
      (w.photos || []).length > 0 &&
        h(
          'div',
          { class: 'photos' },
          w.photos.map((p, n) =>
            h(
              'button',
              { type: 'button', 'aria-label': '看第 ' + (n + 1) + ' 張圖片', onclick: () => openPhoto(p) },
              picture(p, small(i) ? 'thumb' : 'shot')
            )
          )
        )
    );
  return [
    h('header', {}, h('h1', { class: 'title' }, '幫' + b.who + '買的'), backLink()),
    h('section', { class: 'card' }, payCard(b)),
    h(
      'main',
      {},
      errorBox(),
      (b.date || b.stop) && h('p', { class: 'muted' }, [b.date && day(b.date), b.stop].filter(Boolean).join('，')),
      (b.wishes || [b]).map(box)
    ), // 順序固定，勾了「沒有賣」才不會換位置
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => openBuy(b) }, '編輯'))
  ];
}

// ----- 加一樣、修改 -----
function openBuy(b, stop) {
  buyAt = b
    ? JSON.parse(JSON.stringify(b))
    : {
        id: newId(),
        trip: trip.id,
        kind: 'item',
        who: buyerAt && view === 'buyer' ? buyerAt : '',
        name: '',
        price: '',
        qty: '1',
        amount: '',
        currency: foreign(),
        real: '',
        realCurrency: foreign(),
        date: stop ? stopAt.date : '',
        stop: stop || ''
      };
  solo('buyEdit');
}
function openFee() {
  buyAt = { id: newId(), trip: trip.id, kind: 'fee', name: '', amount: '', currency: foreign(), who: '' };
  solo('buyEdit');
}
function buyEditView() {
  const f = buyAt,
    item = f.kind === 'item',
    old = buys.some(b => b.id === f.id),
    names = [...new Set(itemsHere().map(b => b.who))];
  const convert = (n, c) => byRate(n, c, PAYS[0]),
    ALL = '所有人';
  const days = h(
    'select',
    {
      id: 'when',
      class: 'text',
      onchange: e => {
        f.date = e.target.value;
        f.stop = '';
        draw(true);
      }
    },
    h('option', { value: '' }, '還沒決定'),
    [...new Set(allDays().concat(f.date || []))].sort().map(d => h('option', { value: d }, day(d)))
  );
  const where = stopSelect(f, 'where');
  where.options[0].textContent = '還沒決定';
  days.value = f.date || '';
  const real =
    item &&
    smallAmount(
      '實際花費',
      f.real,
      f.realCurrency || f.currency,
      v => {
        f.real = v;
      },
      c => {
        if (c !== (f.realCurrency || f.currency)) {
          f.real = num(f.real) ? convert(num(f.real), c) : '';
          f.realCurrency = c;
        }
      }
    );
  settleWish(f);
  return [
    h('header', {}, h('h1', {}, item ? (old ? '修改代購' : '加一樣代購') : old ? '修改運費' : '加運費'), backLink()),
    h('section', { class: 'card' }, item ? wishCard(f) : [h('p', {}, '運費'), amountBox(f, '運費', () => {}, convert)]),
    h(
      'main',
      {},
      errorBox(),
      item &&
        plain(
          'who',
          '誰要的',
          f.who,
          v => {
            f.who = v;
          },
          { list: 'buyers', maxlength: '20' }
        ),
      item &&
        h(
          'datalist',
          { id: 'buyers' },
          names.map(value => h('option', { value }))
        ),
      !item &&
        plain(
          'what',
          '什麼運費',
          f.name,
          v => {
            f.name = v;
          },
          { placeholder: '例如：行李加購、宅配' }
        ),
      item && (f.wishes ? wishBoxes(f, convert) : goodsFields(f, f, '', convert)),
      item &&
        (f.wishes || []).length < 9 &&
        h(
          'button',
          { type: 'button', class: 'small wide', disabled: busy, onclick: () => addWish(f) },
          f.wishes ? '加' + WISH(f.wishes.length) : '加第二志願，買不到就改買'
        ),
      item && field('實際花費（買了再填）', real),
      item && [
        h('div', { class: 'field' }, h('label', { for: 'when' }, '哪一天買'), days),
        h('div', { class: 'field' }, h('label', { for: 'where' }, '在哪裡買'), where)
      ],
      !item &&
        names.length > 0 &&
        field(
          '分給誰',
          chips(
            [ALL].concat(names),
            f.who || ALL,
            v => {
              f.who = v === ALL ? '' : v;
            },
            3,
            true
          )
        ),
      old &&
        h(
          'button',
          {
            type: 'button',
            class: 'link danger',
            onclick: () => {
              if (!sure) {
                sure = true;
                draw(true);
                return;
              }
              dropBuy(f.id);
              leave(null, 'item');
            }
          },
          sure ? '確定刪掉' : '刪掉'
        )
    ),
    h(
      'footer',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'go half',
          disabled: busy,
          onclick: () => {
            const { kept, ...b } = f,
              clean = t => (t || '').replace(/\s+/g, ' ').trim();
            if (b.wishes) {
              b.wishes = b.wishes
                .map(w => ({ ...w, name: clean(w.name), qty: String(countOf(w)) }))
                .filter(w => w.name || num(w.price) || (w.photos || []).length);
              if (b.wishes.length < 2) oneWish(b);
              else settleWish(b);
            }
            Object.assign(b, { name: clean(b.name), who: clean(b.who) }, item ? { qty: String(countOf(b)) } : {});
            error =
              item && !b.who
                ? '請填誰要的。'
                : !b.name || (b.wishes || []).some(w => !w.name)
                  ? item
                    ? '請填買什麼。'
                    : '請填什麼運費。'
                  : !item && !num(b.amount)
                    ? '請填運費多少錢。'
                    : '';
            if (error) {
              draw(true);
              return;
            }
            const before = buys.find(x => x.id === b.id) || {};
            if (!b.rate || num(b.real) !== num(before.real)) b.rate = data.rates['現金'] || 0; // 填實際花費那一刻的匯率
            const had = photosOf(before),
              same = list => (list || []).map(p => had.find(x => x.id === p.id) || p);
            if (item) {
              b.photos = same(b.photos);
              (b.wishes || []).forEach(w => {
                w.photos = same(w.photos);
              });
            } // 填的時候可能剛好存到雲端硬碟了
            dropPhotos(had.filter(p => !photosOf(b).some(x => x.id === p.id)));
            putBuy(b);
            renew();
            leave();
          }
        },
        '記下來'
      )
    )
  ];
}

// ----- 志願序：第一個沒有賣，就換下一個 -----
const wishOf = b => ({
  id: newId(),
  name: b.name,
  price: b.price || '',
  qty: b.qty || '1',
  amount: b.amount,
  currency: b.currency,
  photos: b.photos || [],
  ...(b.out && { out: true })
});
function addWish(f) {
  f.wishes = (f.wishes || [wishOf(f)]).concat(wishOf({ name: '', amount: '', currency: f.currency }));
  draw(true);
}
function oneWish(f) {
  // 剩一個就不用排了
  const w = f.wishes[0] || wishOf({ name: '', amount: '', currency: f.currency });
  delete f.wishes;
  delete f.none;
  delete f.out;
  delete f.kept;
  Object.assign(f, {
    name: w.name,
    price: w.price,
    qty: w.qty,
    amount: w.amount,
    currency: w.currency,
    photos: w.photos,
    ...(w.out && { out: true })
  });
}
function wishCard(f) {
  if (f.none && !f.wishes) return h('p', { class: 'state' }, '沒有賣，不用買');
  if (!f.wishes)
    return [h('p', {}, '預期小計'), h('p', { class: 'big' }, fmt(num(f.amount), f.currency), h('small', {}, unit(f.currency)))];
  const at = nowWish(f),
    w = f.wishes[at];
  return at < 0
    ? h('p', { class: 'state' }, '都沒有賣，不用買')
    : [
        h('p', {}, '現在要買' + WISH(at) + (w.name ? '：' + w.name : '')),
        h('p', { class: 'big' }, fmt(num(w.amount), w.currency), h('small', {}, unit(w.currency)))
      ];
}
// 買什麼、單價、數量、圖片。w 是那一個志願，沒有排志願就是代購本身
function goodsFields(f, w, i, convert) {
  const fresh = () => {
    settleWish(f);
    document.querySelector('.card').replaceChildren(...[wishCard(f)].flat());
  };
  const count = h('input', {
    id: 'qty' + i,
    class: 'text',
    inputmode: 'numeric',
    autocomplete: 'off',
    maxlength: '4',
    value: w.qty
  });
  count.addEventListener('input', () => {
    w.qty = count.value = count.value.replace(/\D/g, '');
    fresh();
  });
  count.addEventListener('blur', () => {
    w.qty = count.value = String(countOf(w));
  });
  const step = (text, label, by) =>
    h(
      'button',
      {
        type: 'button',
        class: 'small',
        'aria-label': label,
        onclick: () => {
          w.qty = count.value = String(Math.max(1, countOf(w) + by));
          fresh();
        }
      },
      text
    );
  return [
    plain(
      'what' + i,
      '買什麼',
      w.name,
      v => {
        w.name = v;
        fresh();
      },
      { placeholder: '例如：薯條餅乾禮盒' }
    ),
    field(
      '單價',
      smallAmount(
        (i === '' ? '' : WISH(i) + '的') + '單價',
        w.price,
        w.currency,
        v => {
          w.price = v;
          fresh();
        },
        c => {
          if (c !== w.currency) {
            w.price = num(w.price) ? convert(num(w.price), c) : '';
            w.currency = c;
          }
        }
      )
    ),
    h(
      'div',
      { class: 'field' },
      h('label', { for: 'qty' + i }, '數量'),
      h('div', { class: 'count' }, step('−', '少一個', -1), count, step('＋', '多一個', 1))
    ),
    photoField(w)
  ];
}
function wishBoxes(f, convert) {
  const now = nowWish(f);
  return f.wishes.map((w, i) =>
    h(
      'section',
      { class: 'box' + (i === now ? ' chosen' : ''), 'aria-label': WISH(i) },
      h('h2', {}, WISH(i)),
      goodsFields(f, w, i, convert),
      h(
        'div',
        { class: 'pair' },
        i > 0 &&
          h(
            'button',
            {
              type: 'button',
              class: 'small',
              onclick: () => {
                f.wishes.splice(i - 1, 2, w, f.wishes[i - 1]);
                draw(true);
              }
            },
            '往前移'
          ),
        h(
          'button',
          {
            type: 'button',
            class: 'small',
            onclick: () => {
              f.wishes.splice(i, 1);
              if (f.wishes.length < 2) oneWish(f);
              draw(true);
            }
          },
          '刪掉這個志願'
        )
      )
    )
  );
}
