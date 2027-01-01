import { tinyOf } from './terms.js';

/**
 * 照每個人的餘額，算誰要給誰多少。欠最多的人先給可以收回最多的人，轉帳次數最少。
 * people 是 { 名字: { home, there } }，正的是可以收回，負的是要給別人；there 是用當地的錢另外算的。
 */
export function debtsFrom(people, { home, there }) {
  const tiny = tinyOf(home);
  const side = sign =>
    Object.entries(people)
      .map(([name, person]) => ({ name, left: person.home * sign, person }))
      .filter(({ left }) => left >= tiny)
      .sort((a, b) => b.left - a.left);
  const takers = side(1);
  return side(-1).flatMap(giver => {
    // 用他自己欠款的平均匯率換算，給哪一種錢都能剛好還清
    const mine = giver.person.home / giver.person.there;
    const rate = mine > 0 && Number.isFinite(mine) ? mine : 0;
    return takers.flatMap(taker => {
      const amount = Math.min(giver.left, taker.left);
      if (amount < tiny) return [];
      giver.left -= amount;
      taker.left -= amount;
      const local = there && { [there.name]: rate ? amount / rate : 0 };
      return [{ from: giver.name, to: taker.name, amounts: { [home.name]: amount, ...local } }];
    });
  });
}
