/** 一件會發生很多次的事，可以有很多人在聽。 */
export function createSignal() {
  const listeners = new Set();
  return {
    listen: listener => listeners.add(listener),
    send: () => listeners.forEach(listener => listener())
  };
}

/** 資料在背景更新了，正在看的畫面可以重畫。 */
export const dataChanged = createSignal();
