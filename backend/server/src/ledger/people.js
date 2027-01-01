import { RequestError } from '../errors.js';
import { cleanId, cleanText } from './input.js';
import { EVERYONE, NOBODY } from './terms.js';

const NAME_LENGTH = 20;
const TAG_LENGTH = 12;
const LEFT = -1; // 從名單拿掉了
const BAD_NAME = /[、,，]|^[=+\-@']/;
const NAME_KEYS = ['payer', 'by', 'from', 'to', 'name'];

const nobody = Object.freeze({ tag: '', name: '' });
const publicOf = ({ tag, name }) => ({ tag, name });

const renamed = (person, name) => ({
  ...person,
  name,
  was: [...person.was.filter(old => old !== name && old !== person.name), person.name]
});

/**
 * 誰是誰。每個人自己加入、自己取名字，所以名字會變。名單上的每個人有一個不會變的代號（tag），
 * 手機用只有自己知道的 id 認領那個人，之後只有那支手機可以改名字。
 */
export class People {
  #book;
  #list;
  #createId;

  /** list 是上次存下來的 [{ tag, slot, name, id, was }]，was 是以前用過的名字。 */
  constructor({ book, list = [], createId }) {
    this.#book = book;
    this.#list = list;
    this.#createId = createId;
  }

  /** 要存下來的內容。 */
  get saved() {
    return this.#list;
  }

  /** 給網站看的，不包含每個人的 id。 */
  get shown() {
    return this.#list
      .filter(person => person.slot !== LEFT)
      .sort((a, b) => a.slot - b.slot)
      .map(({ tag, name, id, was }) => ({ tag, name, isClaimed: Boolean(id), was }));
  }

  tagOf(name) {
    return this.#list.find(person => person.slot !== LEFT && person.name === name)?.tag ?? '';
  }

  /**
   * 名單也可以直接在試算表改，所以每次先對一次：名字一樣的是同一個人，換了位置也是；
   * 位置一樣、名字不一樣的是改了名字，以前記過的也一起改。
   */
  settle() {
    const waiting = new Map([...this.#book.members.entries()].filter(([, name]) => name));
    const slotOf = name => [...waiting].find(([, each]) => each === name)?.[0];
    const isSettled = new Set();
    for (const person of this.#list) {
      const slot = slotOf(person.name);
      if (slot === undefined) continue;
      waiting.delete(slot);
      isSettled.add(person.tag);
      person.slot = slot;
    }
    this.#list = this.#list.map(person => {
      if (isSettled.has(person.tag)) return person;
      const name = waiting.get(person.slot);
      waiting.delete(person.slot);
      if (!name) return { ...person, slot: LEFT }; // 寫回來還是同一個人
      this.#book.renameInRecords(person.name, name);
      return renamed(person, name);
    });
    waiting.forEach((name, slot) => this.#list.push({ tag: this.#newTag(), slot, name, id: '', was: [] }));
  }

  /** 別支手機還不知道有人改了名字，送來的還是舊的，所以換成現在的名字。 */
  currentName(name) {
    if (!name || this.#book.members.includes(name)) return name;
    return this.#list.find(({ was }) => was.includes(name))?.name ?? name;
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
  join({ id, tag, name }) {
    const known = this.#ofPhone(cleanId(id));
    if (known) return publicOf(known);
    if (!tag && !name) return nobody;
    const wanted = tag || this.#add(this.#cleanName(name));
    const person = this.#list.find(each => each.tag === wanted && each.slot !== LEFT);
    if (!person) throw new RequestError('名單上沒有這個人了，請重新整理。');
    if (person.id) throw new RequestError(`已經有人是「${person.name}」了。`);
    person.id = id;
    return publicOf(person);
  }

  rename(id, text) {
    const person = this.#ofPhone(cleanId(id));
    if (!person) throw new RequestError('只能改自己的名字，要在加入這一團的那支手機改。');
    const name = this.#cleanName(text, person);
    if (name === person.name) return publicOf(person);
    this.#book.renameInRecords(person.name, name);
    this.#book.renameMember(person.slot, name);
    const now = renamed(person, name);
    this.#list = this.#list.map(each => (each === person ? now : each));
    return publicOf(now);
  }

  #ofPhone(id) {
    return this.#list.find(person => person.id === id && person.slot !== LEFT);
  }

  #add(name) {
    this.#book.addMember(name);
    this.settle();
    return this.tagOf(name);
  }

  #newTag() {
    return this.#createId().slice(0, TAG_LENGTH);
  }

  /** person 是要改名字的人，新加入的沒有。 */
  #cleanName(text, person) {
    const name = cleanText(text, 100);
    if (!name) throw new RequestError('請填你的名字。');
    if (name.length > NAME_LENGTH) throw new RequestError(`名字最多 ${NAME_LENGTH} 個字。`);
    if (BAD_NAME.test(name) || [EVERYONE, NOBODY].includes(name))
      throw new RequestError(`「${name}」不能當作名字，請換一個寫法。`);
    const others = this.#list.filter(each => each !== person);
    const same = others.find(each => each.slot !== LEFT && each.name === name);
    if (same && !same.id && !person) throw new RequestError(`「${name}」已經在名單上了，是你的話就從下面選。`);
    if (same) throw new RequestError(`已經有人叫「${name}」了，請換一個名字。`);
    if (others.some(each => each.name === name || each.was.includes(name)))
      throw new RequestError(`「${name}」有別人用過了，請換一個名字。`);
    return name;
  }
}
