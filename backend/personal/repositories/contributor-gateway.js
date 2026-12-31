const COMMITS = 'https://api.github.com/repos/kingdom84521/trip-money-helper/commits';
const PAGE_SIZE = 100;
const CO_AUTHORS = /^co-authored-by:.*<([^>]+)>/gim;

const emailsOf = ({ commit }) => [commit.author.email, ...[...commit.message.matchAll(CO_AUTHORS)].map(match => match[1])];

/** 這個專案在 GitHub 公開的 commit 紀錄。信箱只在手機上比對，不會送出去。 */
export class ContributorGateway {
  #fetch;

  constructor(fetch) {
    this.#fetch = fetch;
  }

  /** 讀不到（沒有網路、GitHub 說太多次了）就丟錯誤。 */
  async includes(email) {
    for (let page = 1; ; page++) {
      const response = await this.#fetch(`${COMMITS}?per_page=${PAGE_SIZE}&page=${page}`);
      if (!response.ok) throw new Error('讀不到 commit 紀錄');
      const commits = await response.json();
      if (commits.flatMap(emailsOf).some(found => found.toLowerCase() === email)) return true;
      if (commits.length < PAGE_SIZE) return false;
    }
  }
}
