import { currentTrip } from '../../../entities/trip/index.js';
import { api } from '../../../shared/api/index.js';

/**
 * 要給、要收的錢用哪一個幣別看。欠款（debts）和代購收錢（purchases）各記各的，記帳和行程不受影響。
 * 還沒有匯率的時候只能看當地的錢。
 */
export function currencyChoice(page, where) {
  const { money } = currentTrip;
  const isHome = api.preferences.seesInHomeCurrency(where) && !money.isSingle && money.cashRate > 0;
  return {
    value: isHome ? money.home : money.local,
    onPick: currency => {
      api.preferences.setSeesInHomeCurrency(where, currency === money.home);
      page.redraw();
    }
  };
}

/** 把當地的錢換成選的幣別，用現在的現金匯率。 */
export function inChosenCurrency(amount, currency) {
  const { money } = currentTrip;
  return { amount: currency === money.local ? amount : amount * money.cashRate, currency };
}
