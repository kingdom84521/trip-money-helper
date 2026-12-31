import { h, present } from './dom.js';

/**
 * 一層一層的頁面，以及把現在這一頁畫出來。
 *
 * 每一頁是 { name, start(params), render(page), isLive, onTick(page), onShow(page), onHide(page) }：
 *   start 回傳這一頁一開始的 state；render 回傳 { header, top, main, footer, bottom }。
 *   isLive 是資料在背景更新時可以重畫的頁面，正在填東西的頁面不行，才不會動到輸入框。
 *   按鈕要做的事用 page.state 拿現在的內容。打字的時候不會重畫，所以 render 時拿到的可能已經是舊的。
 * state 和 params 只能放可以變成 JSON 的東西，重新整理時才帶得回來。
 */
/** 後端丟出來的錯誤可以直接給使用者看。沒有 kind 的就是程式寫錯了，留在 console 給開發人員看。 */
function describeError(error) {
  if (error.kind) return error.message;
  console.error(error);
  return '這裡出錯了，請再試一次。';
}

/** 內容一樣就留著原本的，不然手指按下去到放開之間換掉按鈕，那一下就沒有了。輸入框的字看不出來，一律要換。 */
const isSame = (next, previous) =>
  next === previous || (!next.matches('input') && !next.querySelector('input') && next.isEqualNode(previous));

class Page {
  #screen;
  #live = [];

  constructor(screen, entry, definition) {
    this.#screen = screen;
    this.entry = entry;
    this.definition = definition;
  }

  get params() {
    return this.entry.params;
  }

  get state() {
    return this.entry.state;
  }

  /** 下面那一頁填到一半的內容，例如選地點的頁面要改記帳的頁面。 */
  get parentState() {
    return this.#screen.entryBelow(this.entry)?.state;
  }

  get parentName() {
    return this.#screen.entryBelow(this.entry)?.name;
  }

  /** 現在看得到的那一頁，可能已經不是這一頁了。 */
  get shownPage() {
    return this.#screen.current;
  }

  get error() {
    return this.entry.error || '';
  }

  get isBusy() {
    return this.#screen.isBusy;
  }

  get isShown() {
    return this.#screen.current === this;
  }

  /** 改內容並且重畫。 */
  set(patch) {
    Object.assign(this.entry.state, patch);
    this.redraw();
  }

  /** 正在打字的時候改內容：只更新 live 的部分，不動輸入框。 */
  type(patch) {
    Object.assign(this.entry.state, patch);
    this.touch();
  }

  /** 會跟著打的字一起變的部分。render 會拿到現在畫面上的那一個，不用變就直接回傳它。 */
  live(render) {
    const part = { render, element: render(null) };
    this.#live.push(part);
    return part.element;
  }

  touch() {
    this.#live.forEach(part => {
      const next = part.render(part.element);
      if (isSame(next, part.element)) return;
      part.element.replaceWith(next);
      Object.assign(part, { element: next });
    });
  }

  redraw() {
    if (this.isShown) this.#screen.draw({ keepScroll: true });
  }

  render() {
    this.#live = [];
    return this.definition.render(this);
  }

  /** 做一件要等的事：期間按鈕都不能按，失敗就把原因寫在畫面上。回傳有沒有成功。 */
  run(work) {
    return this.#screen.run(this, work);
  }

  fail(message) {
    this.entry.error = message;
    this.redraw();
    if (message && this.isShown) document.querySelector('.error')?.scrollIntoView({ block: 'center' });
  }

  open(name, params) {
    this.#screen.open(name, params);
  }

  /** 回到上一頁。existing 是已經離開這一頁就不用再退。skip 是連它也不用再看的那一頁，例如剛刪掉的東西。 */
  back({ skip } = {}) {
    if (this.isShown) this.#screen.back(skip);
  }

  replace(name, params) {
    if (this.isShown) this.#screen.replace(name, params);
  }

  /** 換到最外層的一頁，沒有上一頁可以回去。 */
  reset(name, params) {
    this.#screen.reset(name, params);
  }
}

export class Screen {
  #pages;
  #root;
  #stack = [];
  #banner;
  #address;
  #onChangePage;

  /** banner 回傳畫面最上面要一直顯示的東西，例如沒有網路。address 回傳現在的網址。 */
  constructor({ pages, root, banner, address, onChangePage }) {
    this.#pages = new Map(pages.map(page => [page.name, page]));
    this.#root = root;
    this.#banner = banner;
    this.#address = address;
    this.#onChangePage = onChangePage;
    this.current = null;
    this.isBusy = false;
    addEventListener('popstate', event => this.#onPopState(event));
  }

  get stack() {
    return this.#stack;
  }

  entryBelow(entry) {
    return this.#stack[this.#stack.indexOf(entry) - 1];
  }

  open(name, params = {}) {
    this.#top.scroll = scrollY;
    this.#stack.push(this.#createEntry(name, params));
    history.pushState({ depth: this.#depth }, '', location.href);
    this.#show();
  }

  replace(name, params = {}) {
    this.#stack[this.#depth] = this.#createEntry(name, params);
    this.#show();
  }

  reset(name, params = {}) {
    const extra = this.#depth;
    this.#stack = [this.#createEntry(name, params)];
    if (extra > 0) history.go(-extra);
    this.#show();
  }

  back(skip) {
    const isSkipping = skip && this.#depth > 1 && this.#stack[this.#depth - 1].name === skip;
    const steps = isSkipping ? 2 : 1;
    if (this.#depth < steps) return;
    this.#stack.length -= steps;
    history.go(-steps);
    this.#show({ isReturning: true });
  }

  /** 重新整理之後，回到剛才那一頁。那一頁要的東西已經不在了就回傳 false。 */
  resume(stack) {
    if (!stack.length || stack.some(entry => !this.#pages.has(entry.name))) return false;
    this.#stack = stack;
    if ((history.state?.depth || 0) !== this.#depth) this.#rebuildHistory();
    try {
      this.#show({ isReturning: true });
      return true;
    } catch (error) {
      console.error(error);
      this.#stack = [];
      history.replaceState({ depth: 0 }, '', location.href);
      return false;
    }
  }

  draw({ keepScroll = false } = {}) {
    const { header, top, main, footer, bottom, isTight } = this.current.render();
    const { error } = this.current;
    const message = error && h('p', { class: 'error', role: 'alert' }, error);
    const stuck = h('div', { class: 'stuck' }, this.#banner(), header, top);
    this.#root.replaceChildren(...present([stuck, h('main', { class: isTight ? 'tight' : '' }, message, main), footer, bottom]));
    document.documentElement.style.setProperty('--top', `${stuck.offsetHeight}px`);
    if (!keepScroll) scrollTo(0, 0);
  }

  /** 只換最上面的提醒，不動正在填的東西。 */
  drawBanner() {
    document.querySelector('.banner')?.replaceWith(this.#banner());
  }

  /** 資料在背景更新了。正在填東西的頁面不重畫。 */
  refresh() {
    if (this.current?.definition.isLive && !this.isBusy) this.draw({ keepScroll: true });
  }

  /** 時間到了下一分鐘。 */
  tick() {
    if (!this.isBusy) this.current?.definition.onTick?.(this.current);
  }

  async run(page, work) {
    if (this.isBusy) return false;
    this.isBusy = true;
    page.fail('');
    let message = '';
    try {
      await work();
    } catch (error) {
      message = describeError(error);
    }
    this.isBusy = false;
    if (message) page.fail(message);
    else this.current.redraw();
    return !message;
  }

  get #depth() {
    return this.#stack.length - 1;
  }

  get #top() {
    return this.#stack[this.#depth];
  }

  #createEntry(name, params) {
    const definition = this.#pages.get(name);
    if (!definition) throw new Error(`沒有「${name}」這一頁`);
    return { name, params, state: definition.start?.(params) || {}, scroll: 0 };
  }

  #show({ isReturning = false } = {}) {
    this.current?.definition.onHide?.(this.current);
    const entry = this.#top;
    entry.error = '';
    this.#onChangePage();
    this.current = new Page(this, entry, this.#pages.get(entry.name));
    this.draw();
    if (isReturning) scrollTo(0, entry.scroll);
    this.current.definition.onShow?.(this.current, { isReturning });
  }

  #onPopState({ state }) {
    const depth = state?.depth || 0;
    history.replaceState(state, '', this.#address()); // 紀錄裡可能是上一團的網址
    if (depth > this.#depth)
      history.back(); // 重新整理以前留下來的紀錄
    else if (depth < this.#depth) {
      this.#stack.length = depth + 1;
      this.#show({ isReturning: true });
    }
  }

  /** 瀏覽器的紀錄對不上，補回去才能按返回。 */
  #rebuildHistory() {
    history.replaceState({ depth: 0 }, '', location.href);
    this.#stack.slice(1).forEach((_, index) => history.pushState({ depth: index + 1 }, '', location.href));
  }
}
