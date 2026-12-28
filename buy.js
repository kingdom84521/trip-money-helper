// 代購：幫別人買的東西和運費。委託的人不用在團裡，也不會算進大家的分帳。只有自己看得到，存在這支手機並同步到自己的試算表。
// 三種紀錄，用 kind 分：
//   item 要買的東西 { who, name, qty, photos 圖片（見 photo.js）, amount 預期小計, currency, real 實際花費, realCurrency, date, stop }
//   fee  運費 { name, amount, currency, who }，who 是空的就是所有代購的人一起分
//   got  收到的錢 { who, amount, currency, date }
let buys = parsed('split_buys', []), buyAt = null, buyerAt = '';
const buysHere = () => buys.filter(b => b.trip === trip.id);
const itemsHere = () => buysHere().filter(b => b.kind === 'item');
const saveBuys = () => store.set('split_buys', JSON.stringify(buys));
function putBuy(b) { b.at = Date.now(); buys = buys.filter(x => x.id !== b.id).concat(b); saveBuys(); }
function dropBuy(id) { dropPhotos((buys.find(x => x.id === id) || {}).photos); buys = buys.filter(x => x.id !== id); saveBuys(); link.removed = (link.removed || []).concat(id); saveLink(); }

// 有填實際花費就用實際的，還沒填就用預期的
const itemCost = b => (num(b.real) ? local(num(b.real), b.realCurrency || b.currency, b.rate) : local(num(b.amount), b.currency, b.rate));
const feeCost = b => local(num(b.amount), b.currency, b.rate);
// 每個人要收多少。運費照東西的金額比例分，都還沒有金額就平均分
function buyers() {
  const all = buysHere(), items = all.filter(b => b.kind === 'item'), fees = all.filter(b => b.kind === 'fee');
  const names = [...new Set(items.concat(fees).map(b => b.who).filter(Boolean))], buying = [...new Set(items.map(b => b.who))];
  const sum = list => list.reduce((t, b) => t + itemCost(b), 0), whole = sum(items);
  return names.map(who => {
    const own = items.filter(b => b.who === who), goods = sum(own), part = !buying.includes(who) ? 0 : whole ? goods / whole : 1 / buying.length;
    const shared = fees.map(f => ({ f, part: f.who ? (f.who === who ? 1 : 0) : part })).filter(x => x.part).map(x => ({ ...x, cost: feeCost(x.f) * x.part }));
    const got = all.filter(b => b.kind === 'got' && b.who === who), total = goods + shared.reduce((t, x) => t + x.cost, 0);
    return { who, own, goods, fees: shared, total, got, left: total - got.reduce((t, b) => t + local(num(b.amount), b.currency, b.rate), 0) };
  });
}
const settledUp = p => p.got.length > 0 && Math.abs(p.left) <= tiny(foreign()) * 2;
const homeToo = n => (data.currencies.length > 1 && data.rates['現金'] ? money(n * data.rates['現金'], home()) : '');

function buyView() {
  const people = buyers(), items = itemsHere(), fees = buysHere().filter(b => b.kind === 'fee'), left = people.reduce((t, p) => t + Math.max(0, p.left), 0);
  const goods = items.reduce((t, b) => t + itemCost(b), 0), cost = fees.reduce((t, b) => t + feeCost(b), 0);
  const row = (name, sub, right, onclick, shot) => h('button', { type: 'button', class: 'row done-order', onclick }, shot, h('span', {}, h('b', {}, name), sub && h('span', { class: 'muted' }, sub)), right);
  const state = b => (num(b.real) ? h('span', { class: 'tag calm' }, '花了 ' + money(num(b.real), b.realCurrency || b.currency)) : h('span', { class: 'tag' }, '還沒買'));
  const about = p => { const wait = p.own.filter(b => !num(b.real)).length; return !p.own.length ? '只有運費' : p.own.length + ' 樣，' + (wait ? (wait === p.own.length ? '還沒買' : wait + ' 樣還沒買') : '都買了'); };
  return [tripHead('buy'),
    h('section', { class: 'card' }, h('p', {}, '要跟大家收'), h('p', { class: 'big' }, fmt(left, foreign()), h('small', {}, unit(foreign()))), h('p', { class: 'soft' }, '商品 ' + localMoney(goods) + '，運費 ' + localMoney(cost))),
    h('main', {}, errorBox(), notice && h('p', { class: 'note' }, notice),
      people.length > 0 && field('要收錢的人', people.map(p => row(p.who, about(p), settledUp(p) ? h('span', { class: 'tag calm' }, '收到了') : h('b', { class: 'amount' }, localMoney(p.left)), () => { buyerAt = p.who; solo('buyer'); }))),
      items.length > 0 && field('要買的東西', items.map(b => row(b.name + (b.qty ? '，' + b.qty : ''), [b.who, b.date && shortDay(b.date), b.stop].filter(Boolean).join('，'), state(b), () => openBuy(b), thumb(b)))),
      fees.length > 0 && field('運費', fees.map(b => row(b.name, b.who ? '算在' + b.who + '身上' : '所有代購的人一起分', h('b', { class: 'amount' }, money(num(b.amount), b.currency)), () => openBuy(b))))),
    h('footer', {}, h('button', { type: 'button', class: 'half back', onclick: () => openFee() }, '加運費'), h('button', { type: 'button', class: 'go half', onclick: () => openBuy(null) }, '加一樣代購'))];
}

// ----- 跟一個人收多少 -----
function buyerView() {
  const p = buyers().find(x => x.who === buyerAt);
  if (!p) return [h('header', {}, h('h1', {}, buyerAt), backLink()), h('main', {}, h('p', { class: 'note' }, '已經沒有要跟' + buyerAt + '收的錢了。'))];
  const line = (name, sub, right, shot) => h('div', { class: 'line' }, shot, h('div', {}, h('b', {}, name), sub && h('div', { class: 'muted' }, sub)), h('b', { class: 'amount' }, right));
  const done = settledUp(p);
  return [h('header', {}, h('h1', {}, p.who), backLink()),
    h('section', { class: 'card' }, h('p', {}, done ? '已經跟' + p.who + '收了' : '要跟' + p.who + '收'), h('p', { class: 'big' }, fmt(done ? p.total : p.left, foreign()), h('small', {}, unit(foreign()))),
      homeToo(p.left) && !done && h('p', { class: 'soft' }, home() + '的話是 ' + homeToo(p.left)),
      done ? h('button', { type: 'button', class: 'outline', onclick: () => { p.got.forEach(b => dropBuy(b.id)); draw(true); } }, '還沒收到')
        : p.left > tiny(foreign()) && h('button', { type: 'button', class: 'white', onclick: () => { putBuy({ id: newId(), trip: trip.id, kind: 'got', who: p.who, amount: String(Math.round(p.left * 100) / 100), currency: foreign(), date: today(), rate: data.rates['現金'] || 0 }); renew(); draw(true); } }, '收到錢了')),
    h('main', {}, notice && h('p', { class: 'note' }, notice),
      p.own.length > 0 && h('section', { class: 'box' }, h('h2', {}, '東西'), p.own.map(b => line(b.name, [b.qty, !num(b.real) && '還沒買，用預期小計'].filter(Boolean).join('，'), localMoney(itemCost(b)), (b.photos || []).length > 0 && h('button', { type: 'button', 'aria-label': '看' + b.name + '的圖片', onclick: () => openPhoto(b.photos[0]) }, thumb(b))))),
      p.fees.length > 0 && h('section', { class: 'box' }, h('h2', {}, '運費'), p.fees.map(x => line(x.f.name, x.part === 1 ? '' : money(num(x.f.amount), x.f.currency) + '的 ' + Math.round(x.part * 100) + '%', localMoney(x.cost)))),
      !done && p.got.length > 0 && h('section', { class: 'box' }, line('已經收到', '', localMoney(p.total - p.left))),
      h('button', { type: 'button', class: 'small wide', onclick: () => tell(p) }, '傳明細給' + p.who))];
}
async function tell(p) {
  const text = ['幫你買的東西：'].concat(p.own.map(b => b.name + (b.qty ? ' ' + b.qty : '') + '：' + localMoney(itemCost(b)) + (num(b.real) ? '' : '（還沒買，先用預期的金額）')),
    p.fees.map(x => x.f.name + '：' + localMoney(x.cost)), '總共 ' + localMoney(p.total) + (homeToo(p.total) ? '，大約 ' + homeToo(p.total) : '') + '。').join('\n');
  try {
    if (navigator.share) return await navigator.share({ text });
    await navigator.clipboard.writeText(text);
    notice = '已經複製明細。';
  } catch (e) { if (e.name === 'AbortError') return; notice = text; }
  draw(true);
}

// ----- 加一樣、修改 -----
function openBuy(b, stop) {
  buyAt = b ? { ...b } : { id: newId(), trip: trip.id, kind: 'item', who: buyerAt && view === 'buyer' ? buyerAt : '', name: '', qty: '', amount: '', currency: foreign(), real: '', realCurrency: foreign(), date: stop ? stopAt.date : '', stop: stop || '' };
  solo('buyEdit');
}
function openFee() { buyAt = { id: newId(), trip: trip.id, kind: 'fee', name: '', amount: '', currency: foreign(), who: '' }; solo('buyEdit'); }
function buyEditView() {
  const f = buyAt, item = f.kind === 'item', old = buys.some(b => b.id === f.id), names = [...new Set(itemsHere().map(b => b.who))];
  const convert = (n, c) => byRate(n, c, PAYS[0]), ALL = '所有人';
  const days = h('select', { id: 'when', class: 'text', onchange: e => { f.date = e.target.value; f.stop = ''; draw(true); } }, h('option', { value: '' }, '還沒決定'), [...new Set(allDays().concat(f.date || []))].sort().map(d => h('option', { value: d }, day(d))));
  const where = stopSelect(f, 'where');
  where.options[0].textContent = '還沒決定';
  days.value = f.date || '';
  const real = item && smallAmount('實際花費', f.real, f.realCurrency || f.currency, v => { f.real = v; }, c => { if (c !== (f.realCurrency || f.currency)) { f.real = num(f.real) ? convert(num(f.real), c) : ''; f.realCurrency = c; } });
  return [h('header', {}, h('h1', {}, item ? (old ? '修改代購' : '加一樣代購') : old ? '修改運費' : '加運費'), backLink()),
    h('section', { class: 'card' }, h('p', {}, item ? '預期小計' : '運費'), amountBox(f, item ? '預期小計' : '運費', () => {}, convert)),
    h('main', {}, errorBox(),
      item && plain('who', '誰要的', f.who, v => { f.who = v; }, { list: 'buyers', maxlength: '20' }), item && h('datalist', { id: 'buyers' }, names.map(value => h('option', { value }))),
      plain('what', item ? '買什麼' : '什麼運費', f.name, v => { f.name = v; }, { placeholder: item ? '例如：薯條餅乾禮盒' : '例如：行李加購、宅配' }),
      item && plain('qty', '數量', f.qty, v => { f.qty = v; }, { placeholder: '例如：2 盒', maxlength: '20' }),
      item && photoField(f),
      item && field('實際花費（買了再填）', real),
      item && [h('div', { class: 'field' }, h('label', { for: 'when' }, '哪一天買'), days), h('div', { class: 'field' }, h('label', { for: 'where' }, '在哪裡買'), where)],
      !item && names.length > 0 && field('分給誰', chips([ALL].concat(names), f.who || ALL, v => { f.who = v === ALL ? '' : v; }, 3, true)),
      old && h('button', { type: 'button', class: 'link danger', onclick: () => { if (!sure) { sure = true; draw(true); return; } dropBuy(f.id); leave(); } }, sure ? '確定刪掉' : '刪掉')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => {
      const { kept, ...b } = f, clean = t => (t || '').replace(/\s+/g, ' ').trim();
      Object.assign(b, { name: clean(b.name), who: clean(b.who) }, item ? { qty: clean(b.qty) } : {});
      error = item && !b.who ? '請填誰要的。' : !b.name ? (item ? '請填買什麼。' : '請填什麼運費。') : !item && !num(b.amount) ? '請填運費多少錢。' : '';
      if (error) { draw(true); return; }
      const before = buys.find(x => x.id === b.id) || {};
      if (!b.rate || num(b.real) !== num(before.real)) b.rate = data.rates['現金'] || 0; // 填實際花費那一刻的匯率
      const had = before.photos || [];
      if (item) b.photos = (b.photos || []).map(p => had.find(x => x.id === p.id) || p); // 填的時候可能剛好存到雲端硬碟了
      dropPhotos(had.filter(p => !(b.photos || []).some(x => x.id === p.id)));
      putBuy(b); renew(); leave();
    } }, '記下來'))];
}

const BUY_PAGE = {
  key: 'buy', title: '代購', headers: () => [...new Set(['種類', '誰要的', '名稱', '數量', '預期小計', '實際花費', '幣別', '分到的運費（' + foreign() + '）', '要收多少（' + foreign() + '）', '要收多少（' + home() + '）', '哪一天買', '在哪裡買', '圖片'])],
  lines: () => {
    const r2 = n => Math.round(n * 100) / 100, people = buyers();
    return buysHere().map(b => {
      const item = b.kind === 'item', p = people.find(x => x.who === b.who), cost = item ? itemCost(b) : 0;
      const fee = item && p ? p.fees.reduce((t, x) => t + x.cost, 0) * (p.goods ? cost / p.goods : 1 / p.own.length) : 0, all = cost + fee, now = data.rates['現金'] || 0;
      return { id: b.id, cells: { 種類: item ? '東西' : b.kind === 'fee' ? '運費' : '收到的錢', 誰要的: b.who || '所有人', 名稱: b.name || '', 數量: b.qty || '', 預期小計: item ? num(b.amount) || '' : '', 實際花費: item ? (num(b.real) && (b.realCurrency || b.currency) !== b.currency ? r2(b.currency === foreign() ? itemCost(b) : itemCost(b) * (b.rate || now)) : num(b.real) || '') : num(b.amount), 幣別: b.currency,
        ['分到的運費（' + foreign() + '）']: item ? r2(fee) : '', ['要收多少（' + home() + '）']: item && now ? r2(all * now) : '', ['要收多少（' + foreign() + '）']: item ? r2(all) : '', 哪一天買: b.date || '', 在哪裡買: b.stop || '', 圖片: (b.photos || []).filter(p => p.file).map(p => 'https://drive.google.com/file/d/' + p.file + '/view').join('\n'), [GOOGLE.BACKUP]: JSON.stringify(b) } };
    });
  },
  bring: (found, t) => { buys = newer(buys, found, t); saveBuys(); }
};
