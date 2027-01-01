/** 每隔一段時間，還有每次回到 app 的時候做一次。做完回傳 true 就停。回傳的函式可以提早停。 */
export function repeat(work, everyMs) {
  let isBusy = false;
  const run = async () => {
    if (isBusy || document.hidden) return;
    isBusy = true;
    if (await work()) stop();
    isBusy = false;
  };
  const timer = setInterval(run, everyMs);
  const stop = () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', run);
  };
  document.addEventListener('visibilitychange', run);
  return stop;
}
