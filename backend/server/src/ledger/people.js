import { RequestError } from '../errors.js';
import { cleanId, cleanText } from './input.js';
import { EVERYONE, NOBODY } from './terms.js';

const NAME_LENGTH = 20;
const TAG_LENGTH = 12;
const BAD_NAME = /[、,，]|^[=+\-@']/;
const NAME_KEYS = ['payer', 'by', 'from', 'to', 'name'];

const nobody = Object.freeze({ tag: '', name: '' });
const publicOf = ({ tag, name }) => ({ tag, name });
const formerNamesOf = ({ formerNames }) => formerNames.split('、').filter(Boolean);

/**
 * 誰是誰。每個人自己加入、自己取名字，所以名字會變，代號（tag）不會。
 * 手機用只有自己知道的 id 認領那個人，之後只有那支手機可以改名字。
 */
export class People {
  #ledger;
  #claims;
  #createId;

  /** claims 是 { 代號: 手機的 id }，不放在試算表，才不會被別人看到。 */
  constructor({ ledger, claims = {}, createId }) {
    this.#ledger = ledger;
    this.#claims = claims;
    this.#createId = createId;
  }

  /** 要存下來的內容。 */
  get claims() {
    return this.#claims;
  }

  /** 給網站看的，不包含每個人的 id。 */
  get shown() {
    return this.#ledger.people.map(person => ({
      ...publicOf(person),
      isClaimed: this.#isClaimed(person),
      was: formerNamesOf(person)
    }));
  }

  tagOf(name) {
    return this.#ledger.people.find(person => person.name === name)?.tag ?? '';
  }

  /** 別支手機還不知道有人改了名字，送來的還是舊的，所以換成現在的名字。 */
  currentName(name) {
    if (!name || this.#ledger.members.includes(name)) return name;
    return this.#ledger.people.find(person => formerNamesOf(person).includes(name))?.name ?? name;
  }

  /** 網站送來的一筆內容，裡面的名字全部換成現在的。 */
  withCurrentNames(data) {
    const now = { ...data };
    NAME_KEYS.filter(key => typeof now[key] === 'string').forEach(key => {
      now[key] = this.currentName(now[key]);
    });
    if (Array.isArray(now.share)) now.share = now.share.map(name => this.currentName(name));
    if (Object(now.extra) === now.extra)
      now.extra = Object.fromEntries(Object.entries(now.extra).map(([name, money]) => [this.currentName(name), money]));
    return now;
  }

  /** 只有 id 是問「我是誰」；加上 tag 是認領名單上的人；加上 name 是新加入的人。同一個 id 送幾次都是同一個人。 */
  async join({ id, tag, name }) {
    const known = this.#ofPhone(cleanId(id));
    if (known) return publicOf(known);
    if (!tag && !name) return nobody;
    const wanted = tag || (await this.#add(this.#cleanName(name)));
    const person = this.#ledger.people.find(each => each.tag === wanted);
    if (!person) throw new RequestError('名單上沒有這個人了，請重新整理。');
    if (this.#isClaimed(person)) throw new RequestError(`已經有人是「${person.name}」了。`);
    this.#claims = { ...this.#claims, [person.tag]: id };
    return publicOf(person);
  }

  async rename(id, text) {
    const person = this.#ofPhone(cleanId(id));
    if (!person) throw new RequestError('只能改自己的名字，要在加入這一團的那支手機改。');
    const name = this.#cleanName(text, person);
    if (name === person.name) return publicOf(person);
    const kept = formerNamesOf(person).filter(old => old !== name && old !== person.name);
    await this.#ledger.renameMember(person, { name, formerNames: [...kept, person.name].join('、') });
    return { tag: person.tag, name };
  }

  #isClaimed({ tag }) {
    return Boolean(this.#claims[tag]);
  }

  #ofPhone(id) {
    return this.#ledger.people.find(({ tag }) => this.#claims[tag] === id);
  }

  async #add(name) {
    const tag = this.#createId().slice(0, TAG_LENGTH);
    await this.#ledger.addMember({ name, tag });
    return tag;
  }

  /** person 是要改名字的人，新加入的沒有。 */
  #cleanName(text, person) {
    const name = cleanText(text, 100);
    if (!name) throw new RequestError('請填你的名字。');
    if (name.length > NAME_LENGTH) throw new RequestError(`名字最多 ${NAME_LENGTH} 個字。`);
    if (BAD_NAME.test(name) || [EVERYONE, NOBODY].includes(name))
      throw new RequestError(`「${name}」不能當作名字，請換一個寫法。`);
    const others = this.#ledger.people.filter(each => each !== person);
    const same = others.find(each => each.name === name);
    if (same && !this.#isClaimed(same) && !person) throw new RequestError(`「${name}」已經在名單上了，是你的話就從下面選。`);
    if (same) throw new RequestError(`已經有人叫「${name}」了，請換一個名字。`);
    if (others.some(each => formerNamesOf(each).includes(name)))
      throw new RequestError(`「${name}」有別人用過了，請換一個名字。`);
    return name;
  }
}
