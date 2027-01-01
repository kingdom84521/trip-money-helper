import { RequestError } from '../../errors.js';
import { EVERYONE, NOBODY } from '../terms.js';
import { HEADERS, TAB } from './new-trip-layout.js';

const NO_CENTS = ['JPY', 'KRW', 'VND', 'TWD'];

function readCurrency(text) {
  const found = /^(.+)（([A-Z]{3})）$/.exec(String(text));
  if (!found) throw new RequestError(`「${TAB.SETTING}」的幣別要從選單裡選。`);
  const [, name, code] = found;
  return { name, unit: code === 'TWD' ? '元' : name, digits: NO_CENTS.includes(code) ? 0 : 2, code };
}

function checkMembers(members) {
  const names = members.filter(Boolean);
  names.forEach((name, at) => {
    if (name.includes('、') || [NOBODY, EVERYONE].includes(name))
      throw new RequestError(`「${name}」不能當作名字，請換一個寫法。`);
    if (names.indexOf(name) !== at) throw new RequestError(`有兩個人都叫「${name}」，請改成分得出來的名字。`);
  });
}

/** 讀「分帳設定」：名單、類別、幣別和匯率來源。 */
export function readSetting(table) {
  const { rows } = table;
  const [member, type, method, name, content] = HEADERS[TAB.SETTING];
  const list = header => rows.map(row => String(row[header]).trim());
  const value = Object.fromEntries(rows.filter(row => row[name] !== '').map(row => [row[name], row[content]]));
  const members = list(member);
  members.length = members.findLastIndex(Boolean) + 1;
  checkMembers(members);
  const there = readCurrency(value['旅行當地的錢']);
  const home = readCurrency(value['自己國家的錢']);
  return {
    members,
    types: list(type).filter(Boolean),
    methods: list(method).filter(Boolean),
    home,
    there: there.code === home.code ? null : there, // 在國內旅行只有一種錢
    rateFrom: value['匯率來源'],
    ownRates: { 現金: Number(value['自己填的現金匯率']), 刷卡: Number(value['自己填的刷卡匯率']) },
    googleRate: Number(value['Google 財經現在的匯率']) || 0
  };
}
