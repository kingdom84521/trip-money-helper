// 私人的試算表有哪些分頁、每一頁放什麼。原則：一個分頁只放一種東西，一列就是一件事，算得出來的不重複存。
//   花費      一筆消費                      退稅  一筆要退稅的消費
//   代購清單  一個志願                      代購對帳  一個委託人
//   運費      一筆代購的運費                收款  一次收到代購的錢
// 退稅、運費、收款有資料才會有分頁。總覽全部是公式，從這些分頁算出來（見 look.js）。
// 每一頁：headers 欄位、lines 每一列、bring 換手機時把備份帶回來（沒有的就是不用備份）、look 欄寬和格式。
const homeName = () => home();
const r2 = n => Math.round(n * 100) / 100;
const backup = x => ({ [GOOGLE.BACKUP]: JSON.stringify(x) });
const bringBuys = (found, t) => {
  buys = newer(buys, found, t);
  saveBuys();
};
const ofKind = kind => buysHere().filter(b => b.kind === kind);

const SPEND_PAGE = {
  key: '',
  title: '花費',
  headers: () => ['日期', '買了什麼', '類別', '哪一站', '怎麼付', '金額', '幣別', '匯率', '我付的', '我分擔的'],
  lines: () =>
    entries().map(e => ({
      id: e.id,
      cells: {
        日期: e.date,
        買了什麼: e.item || '還沒填名稱',
        類別: e.type || '沒有分類',
        哪一站: e.stop || '沒有選',
        怎麼付: e.pay || '沒有填',
        金額: e.amount,
        幣別: e.currency,
        匯率: e.rate || '沒有匯率',
        我付的: r2(e.paid),
        我分擔的: e.share === null ? '還沒分攤' : r2(e.share),
        [GOOGLE.BACKUP]: e.r ? JSON.stringify(e.r) : ''
      }
    })),
  bring: (found, t) => {
    records = newer(
      records,
      found.filter(r => r.date),
      t
    );
    saveRecords();
  }
};
const TAX_PAGE = {
  key: 'tax',
  title: '退稅',
  check: true,
  headers: () => ['日期', '店名', '買了什麼', '稅率', '預計退稅', '進度', '收到的退稅'],
  lines: () =>
    mineHere()
      .filter(r => r.refund)
      .map(r => ({
        id: r.id,
        cells: {
          日期: r.date,
          店名: r.store || '還沒填',
          買了什麼: r.item || '還沒填名稱',
          稅率: r.tax,
          預計退稅: refundOf(r),
          進度: shopState(r),
          收到的退稅: r.got !== undefined ? r.got : '還沒收到'
        }
      }))
};
const WISH_PAGE = {
  key: 'buy',
  title: '代購清單',
  check: true,
  headers: () => [
    '誰要的',
    '志願序',
    '買什麼',
    '單價',
    '數量',
    '小計',
    '幣別',
    '狀態',
    '實際花費',
    '哪一天買',
    '在哪裡買',
    '圖片'
  ],
  lines: () =>
    ofKind('item').flatMap(b =>
      (b.wishes || [b]).map((w, i, list) => {
        const turn = b.wishes ? i === nowWish(b) : !b.none,
          real = turn && num(b.real),
          shots = (w.photos || []).filter(p => p.file);
        return {
          id: i ? b.id + ':' + (i + 1) : b.id,
          after: i === 1 ? b.id : i && b.id + ':' + i,
          cells: {
            誰要的: b.who,
            志願序: list.length > 1 ? WISH(i) : '只要這個',
            買什麼: w.name,
            單價: num(w.price) || (num(w.amount) ? r2(num(w.amount) / countOf(w)) : '還沒填'),
            數量: countOf(w),
            小計: num(w.amount) || '還沒填',
            幣別: w.currency,
            狀態: w.out ? '沒有賣' : !turn ? '備案' : real ? '買了' : '還沒買',
            實際花費: !turn
              ? '沒有買'
              : !real
                ? '還沒買'
                : r2(
                    (b.realCurrency || b.currency) === w.currency
                      ? real
                      : w.currency === foreign()
                        ? itemCost(b)
                        : itemCost(b) * (b.rate || data.rates['現金'] || 0)
                  ),
            哪一天買: b.date || '還沒決定',
            在哪裡買: b.stop || '還沒決定',
            圖片: shots.length
              ? { url: 'https://drive.google.com/file/d/' + shots[0].file + '/view', text: '看圖片' }
              : '沒有圖片',
            [GOOGLE.BACKUP]: i ? '' : JSON.stringify(b)
          }
        };
      })
    ),
  bring: bringBuys
};
const OWE_PAGE = {
  key: 'owe',
  title: '代購對帳',
  check: true,
  headers: () => ['誰', '商品', '運費', '代購費', '要收多少', '收到多少', '還差多少', '匯率'],
  lines: () =>
    buyers().map(p => ({
      id: 'owe:' + p.who,
      cells: {
        誰: p.who,
        商品: r2(p.goods),
        運費: r2(p.total - p.goods - p.charge),
        代購費: r2(p.charge),
        要收多少: r2(p.total),
        收到多少: r2(p.total - p.left),
        還差多少: r2(p.left),
        匯率: data.rates['現金'] || '沒有匯率'
      }
    }))
};
const FEE_PAGE = {
  key: 'fee',
  title: '代購運費',
  headers: () => ['名稱', '金額', '幣別', '算在誰身上'],
  lines: () =>
    ofKind('fee').map(b => ({
      id: b.id,
      cells: { 名稱: b.name, 金額: num(b.amount), 幣別: b.currency, 算在誰身上: b.who || '所有代購的人', ...backup(b) }
    })),
  bring: bringBuys
};
const RULE_PAGE = {
  key: 'rule',
  title: '代購費',
  headers: () => ['誰', '怎麼收', '收多少', '每件最低'],
  lines: () =>
    ofKind('rule').map(b => ({
      id: b.id,
      cells: {
        誰: b.who,
        怎麼收: b.how === 'pct' ? '抽 %' : '每件定額',
        收多少: b.how === 'pct' ? num(b.pct) + '%' : money(num(b.each), b.eachCurrency),
        每件最低: b.how === 'pct' && num(b.low) ? money(num(b.low), b.lowCurrency) : '沒有最低',
        ...backup(b)
      }
    })),
  bring: bringBuys
};
const GOT_PAGE = {
  key: 'got',
  title: '代購收款',
  headers: () => ['日期', '誰', '金額', '幣別'],
  lines: () =>
    ofKind('got').map(b => ({
      id: b.id,
      cells: { 日期: b.date, 誰: b.who, 金額: num(b.amount), 幣別: b.currency, ...backup(b) }
    })),
  bring: bringBuys
};
const PAGES = t =>
  [SPEND_PAGE, WISH_PAGE, OWE_PAGE, TAX_PAGE, FEE_PAGE, RULE_PAGE, GOT_PAGE].concat(t.solo ? SHEET_PLAN_PAGE : []);
const ALWAYS = ['', 'buy', 'owe']; // 開檔案時就建好，其他的有資料才建

// 總覽的公式。col 找欄位在哪一欄，from 是分頁的名稱，沒有那一頁就是空的
function overviewFormulas(t, col, from) {
  const [out, home] = [foreign(), data.currencies.length > 1 ? homeName() : ''],
    whole = (part, name, row = 2) => from(part) + col(part, name) + row + ':' + col(part, name);
  const each = body =>
    'MAP(' +
    ['幣別', '匯率', '我分擔的'].map(n => whole('', n)).join(',') +
    ',LAMBDA(unit_,rate_,part_,IF(ISNUMBER(part_),' +
    body +
    ',0)))';
  const inOut = each('IF(unit_="' + out + '",part_,IF(N(rate_)=0,0,part_/rate_))'),
    inHome = each('IF(unit_="' + out + '",part_*N(rate_),part_)');
  // 一列一天、一欄一個類別。第一列是合計，類別照金額由大到小排
  const table =
    '=IFERROR(LET(' +
    [
      'grid_,QUERY(HSTACK(' +
        whole('', '日期') +
        ',' +
        whole('', '類別') +
        ',' +
        inOut +
        '),"select Col1, sum(Col3) where Col1 is not null group by Col1 pivot Col2",0)',
      'body_,CHOOSECOLS(grid_,SEQUENCE(1,COLUMNS(grid_)-1,2))',
      'days_,CHOOSEROWS(body_,SEQUENCE(ROWS(body_)-1,1,2))',
      'full_,VSTACK(CHOOSEROWS(body_,1),BYCOL(days_,LAMBDA(one_,SUM(one_))),MAP(days_,LAMBDA(one_,N(one_))))',
      'rank_,TRANSPOSE(SORT(TRANSPOSE(full_),2,FALSE))',
      'dates_,MAP(CHOOSEROWS(CHOOSECOLS(grid_,1),SEQUENCE(ROWS(grid_)-1,1,2)),LAMBDA(one_,TEXT(one_,"m/d")&"（"&MID("日一二三四五六",WEEKDAY(one_),1)&"）"))',
      'HSTACK(VSTACK("日期","合計",dates_),VSTACK("合計",BYROW(CHOOSEROWS(rank_,SEQUENCE(ROWS(rank_)-1,1,2)),LAMBDA(one_,SUM(one_)))),rank_)'
    ].join(',') +
    '),"還沒有花費")';
  const tax = from('tax') && (state => '(' + whole('tax', '進度') + ',"' + state + '"'),
    wait = ['等海關確認', '海關已確認'];
  return {
    title: t.title,
    out,
    home,
    table,
    cards: [
      ['我總共花了', '=N(B' + (TABLE + 1) + ')', home && '=SUM(' + inHome + ')'],
      ['代購還要收', '=SUMIF(' + whole('owe', '還差多少') + ',">0")', home && '=IFERROR(D4*MAX(' + whole('owe', '匯率') + '),0)'],
      [
        '退稅還沒拿到',
        tax ? '=' + wait.map(s => 'SUMIF' + tax(s) + ',' + whole('tax', '預計退稅') + ')').join('+') : '=0',
        tax ? '=' + wait.map(s => 'COUNTIF' + tax(s) + ')').join('+') + '&" 筆"' : '="沒有要退的稅"'
      ]
    ]
  };
}

// 以前的試算表：備份的內容沒有變，看得出是哪一種就收進來
function bringOld(found) {
  const t = {},
    of = test => found.filter(x => x && x.trip && test(x));
  records = newer(
    records,
    of(x => x.date && !x.kind && 'item' in x),
    t
  );
  saveRecords();
  bringBuys(
    of(x => x.kind),
    t
  );
}
