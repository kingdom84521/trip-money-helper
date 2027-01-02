import { TABLE_ROW } from '../../domain/overview-position.js';

/** 總覽的內容：三張卡片和一張表，全部是公式。 */
const PROXY = '代購';
const EMPTY = '還沒有花費';
const WAITING_STATES = ['等海關確認', '海關已確認'];

function formulasFor({ money, source }) {
  const column = (part, name) => `${source.range(part)}${source.column(part, name)}2:${source.column(part, name)}`;
  const { local } = money;

  /** 每一筆都換成當地或本國的錢。own 是自己的，proxy 是幫別人買的，還沒分攤的不算。 */
  const eachExpense = (part, target) => {
    const inTarget =
      target === local
        ? `IF(unit_="${local}",${part},IF(N(rate_)=0,0,(${part})/rate_))`
        : `IF(unit_="${local}",(${part})*N(rate_),${part})`;
    const columns = ['幣別', '匯率', '我分擔的', PROXY].map(name => column('', name));
    return `MAP(${columns.join(',')},LAMBDA(unit_,rate_,part_,proxy_,IF(ISNUMBER(part_),${inTarget},0)))`;
  };

  const dates = column('', '日期');
  const own = `HSTACK(${dates},${column('', '類別')},${eachExpense('part_-N(proxy_)', local)})`;
  const proxy = `HSTACK(${dates},MAP(${dates},LAMBDA(one_,"${PROXY}")),${eachExpense('N(proxy_)', local)})`;
  const query = `"select Col1, sum(Col3) where Col1 is not null and (Col2 <> '${PROXY}' or Col3 <> 0) group by Col1 pivot Col2"`;

  /** 一列一天、一欄一個類別。第一列是合計，類別照金額由大到小排，代購自己一欄。 */
  const table = [
    `grid_,QUERY(VSTACK(${own},${proxy}),${query},0)`,
    'body_,CHOOSECOLS(grid_,SEQUENCE(1,COLUMNS(grid_)-1,2))',
    'days_,CHOOSEROWS(body_,SEQUENCE(ROWS(body_)-1,1,2))',
    'full_,VSTACK(CHOOSEROWS(body_,1),BYCOL(days_,LAMBDA(one_,SUM(one_))),MAP(days_,LAMBDA(one_,N(one_))))',
    'rank_,TRANSPOSE(SORT(TRANSPOSE(full_),2,FALSE))',
    'dates_,MAP(CHOOSEROWS(CHOOSECOLS(grid_,1),SEQUENCE(ROWS(grid_)-1,1,2)),LAMBDA(one_,TEXT(one_,"m/d")&"（"&MID("日一二三四五六",WEEKDAY(one_),1)&"）"))',
    'HSTACK(VSTACK("日期","合計",dates_),VSTACK("合計",BYROW(CHOOSEROWS(rank_,SEQUENCE(ROWS(rank_)-1,1,2)),LAMBDA(one_,SUM(one_)))),rank_)'
  ];

  return {
    column,
    spentAtHome: `=SUM(${eachExpense('part_', money.home)})`,
    table: `=IF(COUNTA(${dates})=0,"${EMPTY}",IFERROR(LET(${table.join(',')}),"${EMPTY}"))`
  };
}

function refundCard({ column, hasRefunds }) {
  if (!hasRefunds) return ['退稅還沒拿到', '=0', '="沒有要退的稅"'];
  const states = column('tax', '進度');
  const amounts = WAITING_STATES.map(state => `SUMIF(${states},"${state}",${column('tax', '預計退稅')})`);
  const counts = WAITING_STATES.map(state => `COUNTIF(${states},"${state}")`);
  return ['退稅還沒拿到', `=${amounts.join('+')}`, `=${counts.join('+')}&" 筆"`];
}

/** source 告訴這裡每一頁叫什麼名字、欄位在哪一欄（見 OverviewWriter）。 */
export function describeOverview({ title, money }, source) {
  const { column, table, spentAtHome } = formulasFor({ money, source });
  const home = !money.isSingle;
  const currency = name => ({ name, pattern: money.patternOf(name) });
  return {
    title,
    table,
    local: currency(money.local),
    home: home && currency(money.home),
    cards: [
      ['我總共花了', `=N(B${TABLE_ROW + 1})`, home && spentAtHome],
      ['代購還要收', `=SUMIF(${column('owe', '還差多少')},">0")`, home && `=IFERROR(D4*MAX(${column('owe', '匯率')}),0)`],
      refundCard({ column, hasRefunds: source.has('tax') })
    ]
  };
}
