/** 最多等這麼久，還沒有答案就先往下走（結果是 undefined）。手機的詢問可能被收起來，永遠沒有人回答。 */
export function waitAtMost(ms, answer) {
  let timer;
  const giveUp = new Promise(resolve => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([answer, giveUp]).finally(() => clearTimeout(timer));
}
