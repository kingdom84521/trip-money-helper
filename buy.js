// 代購：幫別人買的東西和運費。委託的人不用在團裡，也不會算進大家的分帳。只有自己看得到，存在這支手機並同步到自己的試算表。
// 三種紀錄，用 kind 分：
//   item 要買的東西 { who, name, price 單價, qty 幾個, amount 預期小計（單價乘數量，程式算的）, photos 圖片（見 photo.js）, currency, real 實際花費, realCurrency, date, stop }
//        有志願序的多一個 wishes: [{ id, name, price, qty, amount, currency, photos, out 沒有賣 }]，name、qty、amount、photos 是現在輪到的那一個（見 settleWish）
//   fee  運費 { name, amount, currency, who }，who 是空的就是所有代購的人一起分
//   got  收到的錢 { who, amount, currency, date }
let buys = parsed('split_buys', []), buyAt = null, itemAt = '', buyerAt = '';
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
  if (w.price === undefined) Object.assign(w, { price: num(w.amount) ? round(num(w.amount) / countOf(w)) : '', qty: String(countOf(w)) }); // 以前是直接填小計
  w.amount = num(w.price) ? round(num(w.price) * countOf(w)) : '';
}
function settleWish(b) {
  delete b.none;
  if (b.kind !== 'item') return b;
  if (!b.wishes) { multiply(b); return b.out ? Object.assign(b, { none: true, real: '', amount: '' }) : b; }
  b.wishes.forEach(multiply);
  const at = nowWish(b), w = b.wishes[Math.max(0, at)];
  Object.assign(b, { name: w.name, price: w.price, qty: w.qty, amount: at < 0 ? '' : w.amount, currency: w.currency, photos: w.photos || [] });
  if (at < 0) Object.assign(b, { none: true, real: '' });
  return b;
}
const toBuy = b => !num(b.real) && !b.none;
// 清單上只寫第幾志願，其他的點進去看
const wishText = b => (b.wishes && !b.none ? WISH(nowWish(b)) : '');
const nextWish = b => (b.wishes || []).slice(nowWish(b) + 1).find(w => !w.out);
function putBuy(b) { settleWish(b); b.at = Date.now(); buys = buys.filter(x => x.id !== b.id).concat(b); saveBuys(); }
function dropBuy(id) { dropPhotos(photosOf(buys.find(x => x.id === id) || {})); buys = buys.filter(x => x.id !== id); saveBuys(); link.removed = (link.removed || []).concat(id); saveLink(); }

// 有填實際花費就用實際的，還沒填就用預期的
const itemCost = b => (num(b.real) ? local(num(b.real), b.realCurrency || b.currency, b.rate) : local(num(b.amount), b.currency, b.rate));
const feeCost = b => local(num(b.amount), b.currency, b.rate);
// 每個人要收多少。運費照東西的金額比例分，都還沒有金額就平均分
function buyers() {
  const all = buysHere(), items = all.filter(b => b.kind === 'item'), fees = all.filter(b => b.kind === 'fee');
  const names = [...new Set(items.concat(fees).map(b => b.who).filter(Boolean))], buying = [...new Set(items.filter(b => !b.none).map(b => b.who))];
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
  const state = b => (num(b.real) ? h('span', { class: 'tag calm' }, '花了 ' + money(num(b.real), b.realCurrency || b.currency)) : h('span', { class: 'tag' + (b.none ? ' calm' : '') }, b.none ? '都沒有賣' : '還沒買'));
  const about = p => { const wait = p.own.filter(toBuy).length; return !p.own.length ? '只有運費' : p.own.length + ' 樣，' + (wait ? (wait === p.own.length ? '還沒買' : wait + ' 樣還沒買') : '都買了'); };
  return [tripHead('buy'),
    h('section', { class: 'card' }, h('p', {}, '要跟大家收'), h('p', { class: 'big' }, fmt(left, foreign()), h('small', {}, unit(foreign()))), h('p', { class: 'soft' }, '商品 ' + localMoney(goods) + '，運費 ' + localMoney(cost))),
    h('main', {}, errorBox(), notice && h('p', { class: 'note' }, notice),
      people.length > 0 && field('要收錢的人', people.map(p => row(p.who, about(p), settledUp(p) ? h('span', { class: 'tag calm' }, '收到了') : h('b', { class: 'amount' }, localMoney(p.left)), () => { buyerAt = p.who; solo('buyer'); }))),
      items.length > 0 && field('要買的東西', items.map(b => row(b.name + howMany(b), [b.who, b.date && shortDay(b.date), wishText(b)].filter(Boolean).join('，'), state(b), () => openItem(b), thumb(b)))),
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
      p.own.length > 0 && h('section', { class: 'box' }, h('h2', {}, '東西'), p.own.map(b => line(b.name + howMany(b), [b.none ? '都沒有賣' : toBuy(b) && '還沒買', wishText(b)].filter(Boolean).join('，'), localMoney(itemCost(b)), (b.photos || []).length > 0 && h('button', { type: 'button', 'aria-label': '看' + b.name + '的圖片', onclick: () => openPhoto(b.photos[0]) }, thumb(b))))),
      p.fees.length > 0 && h('section', { class: 'box' }, h('h2', {}, '運費'), p.fees.map(x => line(x.f.name, x.part === 1 ? '' : money(num(x.f.amount), x.f.currency) + '的 ' + Math.round(x.part * 100) + '%', localMoney(x.cost)))),
      !done && p.got.length > 0 && h('section', { class: 'box' }, line('已經收到', '', localMoney(p.total - p.left))),
      h('button', { type: 'button', class: 'small wide', onclick: () => tell(p) }, '傳明細給' + p.who))];
}
async function tell(p) {
  const text = ['幫你買的東西：'].concat(p.own.map(b => b.name + howMany(b) + '：' + (b.none ? '都沒有賣，沒有買' : localMoney(itemCost(b)) + (toBuy(b) ? '（還沒買，先用預期的金額' + (nextWish(b) ? '，沒有就買' + nextWish(b).name : '') + '）' : ''))),
    p.fees.map(x => x.f.name + '：' + localMoney(x.cost)), '總共 ' + localMoney(p.total) + (homeToo(p.total) ? '，大約 ' + homeToo(p.total) : '') + '。').join('\n');
  try {
    if (navigator.share) return await navigator.share({ text });
    await navigator.clipboard.writeText(text);
    notice = '已經複製明細。';
  } catch (e) { if (e.name === 'AbortError') return; notice = text; }
  draw(true);
}

// ----- 看一樣代購：在店裡只要勾「沒有賣」，其他的要按編輯 -----
function openItem(b) { itemAt = b.id; into('item'); }
function itemView() {
  const b = buys.find(x => x.id === itemAt);
  if (!b) return [h('header', {}, h('h1', {}, '代購'), backLink()), h('main', {}, h('p', { class: 'note' }, '這一樣已經刪掉了。'))];
  const bought = num(b.real), now = nowWish(b);
  const box = (w, i) => h('section', { class: 'box' + (b.wishes && i === now ? ' chosen' : '') },
    h('div', { class: 'line' }, h('h2', {}, b.wishes ? WISH(i) : '要買的'), !bought && check('沒有賣', Boolean(w.out), on => { // 馬上記下來
      const next = JSON.parse(JSON.stringify(b));
      (next.wishes ? next.wishes[i] : next).out = on;
      putBuy(next); renew();
    })),
    h('div', { class: 'line' }, h('b', {}, w.name + howMany(w)), num(w.price) > 0 && h('b', { class: 'amount' }, money(num(w.price) * countOf(w), w.currency))),
    (w.photos || []).length > 0 && h('div', { class: 'photos' }, w.photos.map((p, n) => h('button', { type: 'button', 'aria-label': '看第 ' + (n + 1) + ' 張圖片', onclick: () => openPhoto(p) }, picture(p, 'shot')))));
  return [h('header', {}, h('h1', { class: 'title' }, '幫' + b.who + '買的'), backLink()),
    h('section', { class: 'card' }, bought ? [h('p', {}, '買了：' + b.name), h('p', { class: 'big' }, fmt(bought, b.realCurrency || b.currency), h('small', {}, unit(b.realCurrency || b.currency)))] : wishCard(b)),
    h('main', {}, errorBox(), (b.date || b.stop) && h('p', { class: 'muted' }, [b.date && day(b.date), b.stop].filter(Boolean).join('，')), (b.wishes || [b]).map(box)),
    h('footer', {}, h('button', { type: 'button', class: 'go half', onclick: () => openBuy(b) }, '編輯'))];
}

// ----- 加一樣、修改 -----
function openBuy(b, stop) {
  buyAt = b ? JSON.parse(JSON.stringify(b)) : { id: newId(), trip: trip.id, kind: 'item', who: buyerAt && view === 'buyer' ? buyerAt : '', name: '', price: '', qty: '1', amount: '', currency: foreign(), real: '', realCurrency: foreign(), date: stop ? stopAt.date : '', stop: stop || '' };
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
  settleWish(f);
  return [h('header', {}, h('h1', {}, item ? (old ? '修改代購' : '加一樣代購') : old ? '修改運費' : '加運費'), backLink()),
    h('section', { class: 'card' }, item ? wishCard(f) : [h('p', {}, '運費'), amountBox(f, '運費', () => {}, convert)]),
    h('main', {}, errorBox(),
      item && plain('who', '誰要的', f.who, v => { f.who = v; }, { list: 'buyers', maxlength: '20' }), item && h('datalist', { id: 'buyers' }, names.map(value => h('option', { value }))),
      !item && plain('what', '什麼運費', f.name, v => { f.name = v; }, { placeholder: '例如：行李加購、宅配' }),
      item && (f.wishes ? wishBoxes(f, convert) : goodsFields(f, f, '', convert)),
      item && (f.wishes || []).length < 9 && h('button', { type: 'button', class: 'small wide', disabled: busy, onclick: () => addWish(f) }, f.wishes ? '加' + WISH(f.wishes.length) : '加第二志願，買不到就改買'),
      item && field('實際花費（買了再填）', real),
      item && [h('div', { class: 'field' }, h('label', { for: 'when' }, '哪一天買'), days), h('div', { class: 'field' }, h('label', { for: 'where' }, '在哪裡買'), where)],
      !item && names.length > 0 && field('分給誰', chips([ALL].concat(names), f.who || ALL, v => { f.who = v === ALL ? '' : v; }, 3, true)),
      old && h('button', { type: 'button', class: 'link danger', onclick: () => { if (!sure) { sure = true; draw(true); return; } dropBuy(f.id); leave(null, 'item'); } }, sure ? '確定刪掉' : '刪掉')),
    h('footer', {}, h('button', { type: 'button', class: 'go half', disabled: busy, onclick: () => {
      const { kept, ...b } = f, clean = t => (t || '').replace(/\s+/g, ' ').trim();
      if (b.wishes) {
        b.wishes = b.wishes.map(w => ({ ...w, name: clean(w.name), qty: String(countOf(w)) })).filter(w => w.name || num(w.price) || (w.photos || []).length);
        if (b.wishes.length < 2) oneWish(b); else settleWish(b);
      }
      Object.assign(b, { name: clean(b.name), who: clean(b.who) }, item ? { qty: String(countOf(b)) } : {});
      error = item && !b.who ? '請填誰要的。'  : !b.name || (b.wishes || []).some(w => !w.name) ? (item ? '請填買什麼。' : '請填什麼運費。') : !item && !num(b.amount) ? '請填運費多少錢。' : '';
      if (error) { draw(true); return; }
      const before = buys.find(x => x.id === b.id) || {};
      if (!b.rate || num(b.real) !== num(before.real)) b.rate = data.rates['現金'] || 0; // 填實際花費那一刻的匯率
      const had = photosOf(before), same = list => (list || []).map(p => had.find(x => x.id === p.id) || p);
      if (item) { b.photos = same(b.photos); (b.wishes || []).forEach(w => { w.photos = same(w.photos); }); } // 填的時候可能剛好存到雲端硬碟了
      dropPhotos(had.filter(p => !photosOf(b).some(x => x.id === p.id)));
      putBuy(b); renew(); leave();
    } }, '記下來'))];
}


// ----- 志願序：第一個沒有賣，就換下一個 -----
const wishOf = b => ({ id: newId(), name: b.name, price: b.price || '', qty: b.qty || '1', amount: b.amount, currency: b.currency, photos: b.photos || [], ...(b.out && { out: true }) });
function addWish(f) {
  f.wishes = (f.wishes || [wishOf(f)]).concat(wishOf({ name: '', amount: '', currency: f.currency }));
  draw(true);
}
function oneWish(f) { // 剩一個就不用排了
  const w = f.wishes[0] || wishOf({ name: '', amount: '', currency: f.currency });
  delete f.wishes; delete f.none; delete f.out; delete f.kept;
  Object.assign(f, { name: w.name, price: w.price, qty: w.qty, amount: w.amount, currency: w.currency, photos: w.photos, ...(w.out && { out: true }) });
}
function wishCard(f) {
  if (f.none && !f.wishes) return h('p', { class: 'state' }, '沒有賣，不用買');
  if (!f.wishes) return [h('p', {}, '預期小計'), h('p', { class: 'big' }, fmt(num(f.amount), f.currency), h('small', {}, unit(f.currency)))];
  const at = nowWish(f), w = f.wishes[at];
  return at < 0 ? h('p', { class: 'state' }, '都沒有賣，不用買') : [h('p', {}, '現在要買' + WISH(at) + (w.name ? '：' + w.name : '')), h('p', { class: 'big' }, fmt(num(w.amount), w.currency), h('small', {}, unit(w.currency)))];
}
// 買什麼、單價、數量、圖片。w 是那一個志願，沒有排志願就是代購本身
function goodsFields(f, w, i, convert) {
  const fresh = () => { settleWish(f); document.querySelector('.card').replaceChildren(...[wishCard(f)].flat()); };
  const count = h('input', { id: 'qty' + i, class: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', value: w.qty });
  count.addEventListener('input', () => { w.qty = count.value = count.value.replace(/\D/g, ''); fresh(); });
  count.addEventListener('blur', () => { w.qty = count.value = String(countOf(w)); });
  const step = (text, label, by) => h('button', { type: 'button', class: 'small', 'aria-label': label, onclick: () => { w.qty = count.value = String(Math.max(1, countOf(w) + by)); fresh(); } }, text);
  return [plain('what' + i, '買什麼', w.name, v => { w.name = v; fresh(); }, { placeholder: '例如：薯條餅乾禮盒' }),
    field('單價', smallAmount((i === '' ? '' : WISH(i) + '的') + '單價', w.price, w.currency, v => { w.price = v; fresh(); }, c => { if (c !== w.currency) { w.price = num(w.price) ? convert(num(w.price), c) : ''; w.currency = c; } })),
    h('div', { class: 'field' }, h('label', { for: 'qty' + i }, '數量'), h('div', { class: 'count' }, step('−', '少一個', -1), count, step('＋', '多一個', 1))),
    photoField(w)];
}
function wishBoxes(f, convert) {
  const now = nowWish(f);
  return f.wishes.map((w, i) => h('section', { class: 'box' + (i === now ? ' chosen' : ''), 'aria-label': WISH(i) },
    h('div', { class: 'line' }, h('h2', {}, WISH(i)), check('沒有賣', Boolean(w.out), on => { w.out = on; })),
    goodsFields(f, w, i, convert),
    h('div', { class: 'pair' }, i > 0 && h('button', { type: 'button', class: 'small', onclick: () => { f.wishes.splice(i - 1, 2, w, f.wishes[i - 1]); draw(true); } }, '往前移'),
      h('button', { type: 'button', class: 'small', onclick: () => { f.wishes.splice(i, 1); if (f.wishes.length < 2) oneWish(f); draw(true); } }, '刪掉這個志願'))));
}

const BUY_PAGE = {
  key: 'buy', title: '代購', headers: () => [...new Set(['種類', '誰要的', '名稱', '數量', '預期小計', '實際花費', '幣別', '分到的運費（' + foreign() + '）', '要收多少（' + foreign() + '）', '要收多少（' + home() + '）', '哪一天買', '在哪裡買', '圖片', '志願序', '單價', '狀態'])],
  lines: () => {
    const r2 = n => Math.round(n * 100) / 100, people = buyers();
    const now = data.rates['現金'] || 0, blank = Object.fromEntries(BUY_PAGE.headers().map(n => [n, '']));
    const links = list => (list || []).filter(p => p.file).map(p => 'https://drive.google.com/file/d/' + p.file + '/view').join('\n');
    return buysHere().flatMap(b => {
      const common = { ...blank, 誰要的: b.who || '所有人', 幣別: b.currency, [GOOGLE.BACKUP]: JSON.stringify(b) };
      if (b.kind !== 'item') return [{ id: b.id, cells: { ...common, 種類: b.kind === 'fee' ? '運費' : '收到的錢', 名稱: b.name || '', 實際花費: num(b.amount), 哪一天買: b.date || '' } }];
      const p = people.find(x => x.who === b.who), cost = itemCost(b), fee = p && !b.none ? p.fees.reduce((t, x) => t + x.cost, 0) * (p.goods ? cost / p.goods : 1 / p.own.filter(x => !x.none).length) : 0, all = cost + fee;
      const real = !num(b.real) ? '' : (b.realCurrency || b.currency) === b.currency ? num(b.real) : r2(b.currency === foreign() ? cost : cost * (b.rate || now));
      // 一個志願一列，現在輪到的那一列才有實際花費和要收多少。完整的內容只放在第一列
      return (b.wishes || [b]).map((w, i, list) => {
        const turn = !b.wishes ? !b.none : i === nowWish(b);
        return { id: i ? b.id + ':' + (i + 1) : b.id, after: i === 1 ? b.id : i && b.id + ':' + i, cells: { ...common, 種類: '東西', 名稱: w.name, 單價: num(w.price) || '', 數量: countOf(w), 預期小計: num(w.price) ? r2(num(w.price) * countOf(w)) : num(w.amount) || '', 幣別: w.currency,
          志願序: list.length > 1 ? WISH(i) : '只有一個', 狀態: w.out ? '沒有賣' : !turn ? '備案' : real ? '買了' : '還沒買', 哪一天買: b.date || '', 在哪裡買: b.stop || '', 圖片: links(w.photos),
          ...(turn && { 實際花費: real, ['分到的運費（' + foreign() + '）']: r2(fee), ['要收多少（' + home() + '）']: now ? r2(all * now) : '', ['要收多少（' + foreign() + '）']: r2(all) }), ...(i && { [GOOGLE.BACKUP]: '' }) } };
      });
    });
  },
  bring: (found, t) => { buys = newer(buys, found, t); saveBuys(); }
};
