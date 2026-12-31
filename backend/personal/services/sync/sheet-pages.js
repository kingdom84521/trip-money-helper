import { parseSheetDate, parseSheetTime } from '../../../common/dates.js';
import { roundToCents, toNumber } from '../../../common/numbers.js';
import { buyerAccounts, costOf } from '../../domain/purchase-accounts.js';
import { activeWishIndex, isBought, PurchaseKind, quantityOf, wishesOf, wishLabel } from '../../domain/purchase.js';
import { expectedRefund, refundShops, refundStateOf } from '../../domain/tax-refund.js';
import { StepKind } from '../../domain/itinerary.js';

/**
 * 私人的試算表有哪些分頁、每一頁放什麼。原則：一個分頁只放一種東西，一列就是一件事，算得出來的不重複存。
 *   花費      一筆消費                退稅      一筆要退稅的消費
 *   代購清單  一個志願                代購對帳  一個委託人
 *   代購運費  一筆運費                代購費    一個人怎麼收
 *   代購收款  一次收到的錢            行程      「只有我」的團才有，在試算表填，網站只讀
 * 有資料才會有分頁，前三頁（花費、代購清單、代購對帳）開檔案時就建好。
 */

const BACKUP = '網站備份';
const backup = item => ({ [BACKUP]: JSON.stringify(item) });

const expensePage = {
  part: '',
  title: '花費',
  isAlways: true,
  headers: ['日期', '買了什麼', '類別', '哪一站', '怎麼付', '金額', '幣別', '匯率', '我付的', '我分擔的', '代購'],
  lines: context =>
    context.entries.map(entry => ({
      id: entry.id,
      cells: {
        日期: entry.date,
        買了什麼: entry.item || '還沒填名稱',
        類別: entry.type || '沒有分類',
        哪一站: entry.stop || '沒有選',
        怎麼付: entry.pay || '沒有填',
        金額: entry.amount,
        幣別: entry.currency,
        匯率: entry.rate || '沒有匯率',
        我付的: roundToCents(entry.paid),
        我分擔的: entry.share === null ? '還沒分攤' : roundToCents(entry.share),
        代購: roundToCents(entry.proxy),
        [BACKUP]: entry.record ? JSON.stringify(entry.record) : ''
      }
    })),
  backsUp: 'records'
};

function realCost(purchase, wish, money) {
  const currency = purchase.realCurrency || purchase.currency;
  if (currency === wish.currency) return toNumber(purchase.real);
  const local = costOf(purchase, money);
  return wish.currency === money.local ? local : local * (purchase.rate || money.cashRate);
}

function wishState(purchase, wish, isActive) {
  if (wish.out) return '沒有賣';
  if (!isActive) return '備案';
  return isBought(purchase) ? '買了' : '還沒買';
}

function realCostCell(purchase, wish, { isActive, money }) {
  if (!isActive) return '沒有買';
  return isBought(purchase) ? roundToCents(realCost(purchase, wish, money)) : '還沒買';
}

function unitPrice(wish) {
  const amount = toNumber(wish.amount);
  return toNumber(wish.price) || (amount ? roundToCents(amount / quantityOf(wish)) : '還沒填');
}

function photoCell(wish) {
  const saved = (wish.photos || []).find(photo => photo.file);
  return saved ? { url: `https://drive.google.com/file/d/${saved.file}/view`, text: '看圖片' } : '沒有圖片';
}

const wishRowId = (purchase, index) => (index ? `${purchase.id}:${index + 1}` : purchase.id);

function wishLines(purchase, money) {
  return wishesOf(purchase).map((wish, index, wishes) => {
    const isActive = purchase.wishes ? index === activeWishIndex(purchase) : !purchase.none;
    return {
      id: wishRowId(purchase, index),
      after: index && wishRowId(purchase, index - 1),
      cells: {
        誰要的: purchase.who,
        志願序: wishes.length > 1 ? wishLabel(index) : '只要這個',
        買什麼: wish.name,
        單價: unitPrice(wish),
        數量: quantityOf(wish),
        小計: toNumber(wish.amount) || '還沒填',
        幣別: wish.currency,
        狀態: wishState(purchase, wish, isActive),
        實際花費: realCostCell(purchase, wish, { isActive, money }),
        哪一天買: purchase.date || '還沒決定',
        在哪裡買: purchase.stop || '還沒決定',
        圖片: photoCell(wish),
        [BACKUP]: index ? '' : JSON.stringify(purchase)
      }
    };
  });
}

const wishPage = {
  part: 'buy',
  title: '代購清單',
  isAlways: true,
  isDerived: true,
  headers: ['誰要的', '志願序', '買什麼', '單價', '數量', '小計', '幣別', '狀態', '實際花費', '哪一天買', '在哪裡買', '圖片'],
  lines: ({ items, money }) => items.flatMap(purchase => wishLines(purchase, money)),
  backsUp: 'purchases'
};

const accountPage = {
  part: 'owe',
  title: '代購對帳',
  isAlways: true,
  isDerived: true,
  unit: money => `${money.patternOf(money.local)}" ${money.local}"`,
  headers: ['誰', '商品', '運費', '代購費', '要收多少', '收到多少', '還差多少', '匯率'],
  lines: ({ purchases, money }) =>
    buyerAccounts(purchases, money).map(account => ({
      id: `owe:${account.who}`,
      cells: {
        誰: account.who,
        商品: roundToCents(account.goods),
        運費: roundToCents(account.total - account.goods - account.charge),
        代購費: roundToCents(account.charge),
        要收多少: roundToCents(account.total),
        收到多少: roundToCents(account.total - account.left),
        還差多少: roundToCents(account.left),
        匯率: money.cashRate || '沒有匯率'
      }
    }))
};

const refundPage = {
  part: 'tax',
  title: '退稅',
  isDerived: true,
  headers: ['日期', '店名', '買了什麼', '稅率', '預計退稅', '進度', '收到的退稅'],
  lines: ({ records, money }) => {
    const shops = refundShops(records, money);
    return records
      .filter(record => record.refund)
      .map(record => ({
        id: record.id,
        cells: {
          日期: record.date,
          店名: record.store || '還沒填',
          買了什麼: record.item || '還沒填名稱',
          稅率: record.tax,
          預計退稅: expectedRefund(record, money),
          進度: refundStateOf(record, shops),
          收到的退稅: record.got ?? '還沒收到'
        }
      }));
  }
};

/** 一筆紀錄就是一列的代購分頁。 */
const purchasePage = (kind, { cells, ...page }) => ({
  ...page,
  lines: ({ purchases, money }) =>
    purchases
      .filter(purchase => purchase.kind === kind)
      .map(purchase => ({ id: purchase.id, cells: { ...cells(purchase, money), ...backup(purchase) } })),
  backsUp: 'purchases'
});

const shippingPage = purchasePage(PurchaseKind.FEE, {
  part: 'fee',
  title: '代購運費',
  headers: ['名稱', '金額', '幣別', '算在誰身上'],
  cells: fee => ({ 名稱: fee.name, 金額: toNumber(fee.amount), 幣別: fee.currency, 算在誰身上: fee.who || '所有代購的人' })
});

const rulePage = purchasePage(PurchaseKind.RULE, {
  part: 'rule',
  title: '代購費',
  headers: ['誰', '怎麼收', '收多少', '每件最低'],
  cells: (rule, money) => {
    const isPercent = rule.how === 'pct';
    const lowest = isPercent && toNumber(rule.low);
    return {
      誰: rule.who,
      怎麼收: isPercent ? '抽 %' : '每件定額',
      收多少: isPercent ? `${toNumber(rule.pct)}%` : money.withUnit(toNumber(rule.each), rule.eachCurrency),
      每件最低: lowest ? money.withUnit(lowest, rule.lowCurrency) : '沒有最低'
    };
  }
});

const receivedPage = purchasePage(PurchaseKind.RECEIVED, {
  part: 'got',
  title: '代購收款',
  headers: ['日期', '誰', '金額', '幣別'],
  cells: entry => ({
    日期: entry.date,
    誰: entry.who,
    金額: (entry.isRefund ? -1 : 1) * toNumber(entry.amount),
    幣別: entry.currency
  })
});

const PRIVATE_PAGES = [expensePage, wishPage, accountPage, refundPage, shippingPage, rulePage, receivedPage];

const STATION = /^(.+) \([^)]*[站場]\)$/;
const REST = /休息/;
const POSITION = /^\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*$/;

function parsePosition(text) {
  const found = POSITION.exec(text);
  return found ? { lat: Number(found[1]), lng: Number(found[2]) } : null;
}

function stepFromRow(names, row) {
  const cell = name => row[names.indexOf(name)] ?? '';
  const text = name => String(cell(name)).trim();
  const label = text('地點');
  const station = STATION.exec(label);
  return {
    date: parseSheetDate(cell('日期')),
    step: {
      time: parseSheetTime(cell('時間')),
      label,
      name: station ? station[1] : label,
      kind: station ? StepKind.VIA : StepKind.STOP,
      ...(REST.test(label) && { rest: true }),
      stay: Number(cell('待幾小時')) || 0,
      way: text('怎麼去下一站'),
      min: cell('要幾分鐘') === '' ? null : Number(cell('要幾分鐘')) || 0,
      note: text('備註'),
      rain: text('雨天備案'),
      map: text('地圖'),
      info: text('查班次'),
      position: parsePosition(text('座標'))
    }
  };
}

/** 把試算表的每一列變成一天一天的行程。沒有日期或地點的列不算。 */
export function readItinerary(names, rows) {
  const days = new Map();
  rows
    .map(row => stepFromRow(names, row))
    .filter(({ date, step }) => date && step.label)
    .forEach(({ date, step }) => days.set(date, [...(days.get(date) || []), step]));
  return [...days.keys()].sort().map(date => ({ date, steps: days.get(date) }));
}

export const itineraryPage = {
  part: 'plan',
  title: '行程',
  isAlways: true,
  isPublic: true,
  headers: ['日期', '時間', '地點', '待幾小時', '怎麼去下一站', '要幾分鐘', '備註', '雨天備案', '地圖', '查班次', '座標'],
  lines: () => []
};

export const pagesFor = trip => (trip.solo ? [...PRIVATE_PAGES, itineraryPage] : PRIVATE_PAGES);
