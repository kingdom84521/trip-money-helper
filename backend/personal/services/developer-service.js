/**
 * 開發人員模式：解除時間限制、清空紀錄。只有這個專案在 GitHub 的 contributor 打得開。
 * 不用登入：連接試算表的 Google 信箱，跟公開的 commit 紀錄裡的作者信箱一樣就是。
 * 這裡沒有伺服器，所以只是不讓其他人看到開關，不是保護資料的鎖。
 */
export class DeveloperService {
  #developer;
  #contributors;
  #account;
  #isAlwaysOn;
  #askedEmail = '';

  constructor({ developer, contributors, account, isAlwaysOn = false }) {
    this.#developer = developer;
    this.#contributors = contributors;
    this.#account = account;
    this.#isAlwaysOn = isAlwaysOn; // 開發用的 build 直接打開選項
  }

  get isVisible() {
    return this.#isAlwaysOn || (this.#isContributor && this.#developer.get().email === this.#account.email);
  }

  get isUnlocked() {
    return Boolean(this.#developer.get().on);
  }

  /** 每次打開 app 在背後讀一次。讀不到就用上次的，下次打開再讀。回傳選項有沒有變。 */
  async refresh() {
    const { email } = this.#account;
    if (!email || this.#askedEmail === email) return false;
    this.#askedEmail = email;
    const before = this.isVisible;
    try {
      this.#developer.contributor = (await this.#contributors.includes(email)) ? email : '';
    } catch {
      return false;
    }
    return before !== this.isVisible;
  }

  /** 連點 7 下。不是 contributor 就什麼都不會發生，回傳 false。 */
  reveal() {
    if (!this.#isContributor) return false;
    if (!this.isVisible) this.#developer.save({ email: this.#account.email, on: false });
    return true;
  }

  setUnlocked(on) {
    this.#developer.save({ ...this.#developer.get(), on });
  }

  /** 關著的時候把 app 關掉，下次打開就要重新點 7 下。 */
  hideIfOff() {
    if (!this.isUnlocked) this.#developer.save({});
  }

  get #isContributor() {
    const { email } = this.#account;
    return Boolean(email) && this.#developer.contributor === email;
  }
}
