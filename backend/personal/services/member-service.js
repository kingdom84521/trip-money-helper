import { ApiError, ErrorKind } from '../../common/api-error.js';
import { currentNames } from './membership.js';

/**
 * 我是這一團的誰。每個人自己加入、自己取名字，之後只能改自己的名字，不能換成別人。
 * trip.member 是只有這支手機知道的代號，有它才能改名字；trip.tag 是名單上的那個人。
 * 那趟旅行的程式還沒更新的話沒有名單的代號（state.people），就跟以前一樣只記名字。
 */
export class MemberService {
  #trips;
  #ledger;
  #createSecret;

  constructor({ trips, ledger, createSecret }) {
    this.#trips = trips;
    this.#ledger = ledger;
    this.#createSecret = createSecret;
  }

  canJoinByName(tripId) {
    return Boolean(this.#peopleOf(tripId));
  }

  /** 名單上還沒有人認領的，可以選。 */
  unclaimed(tripId) {
    return this.#peopleOf(tripId).filter(person => !person.isClaimed);
  }

  canRename(tripId) {
    const { member, tag } = this.#trips.find(tripId);
    return Boolean(member && tag && this.#peopleOf(tripId));
  }

  /** 舊的程式：從名單選，只記在這支手機。 */
  choose(tripId, name) {
    this.#become(tripId, { name });
  }

  /** 新加入的給 name，認領名單上的人給 tag。先記下代號再送，斷線重按還是同一個人。 */
  async join(tripId, { name, tag }) {
    const trip = this.#trips.find(tripId);
    const member = trip.member || this.#createSecret();
    this.#trips.update({ ...trip, member });
    this.#become(tripId, { member, ...(await this.#ledger.join(tripId, { id: member, name, tag })) });
  }

  /** 舊手機給的代號是誰。不在這一團就是 null。 */
  async identify(tripId, member) {
    if (!member || !this.#peopleOf(tripId)) return null;
    const { tag, name } = await this.#ledger.join(tripId, { id: member });
    return tag ? { member, tag, name } : null;
  }

  /** 換手機：identify 找到的那個人就是我。 */
  adopt(tripId, person) {
    this.#become(tripId, person);
  }

  async rename(tripId, name) {
    await this.#ledger.rename(tripId, this.#trips.find(tripId).member, name);
  }

  /**
   * 以前就選好自己是誰的人，自動認領那個名字，不用再選一次。
   * 已經被別支手機認領的，還是可以照常記，只是不能改名字。
   */
  async claimKnown(tripId) {
    const trip = this.#trips.find(tripId);
    const people = this.#peopleOf(tripId);
    if (!people || !trip.me) return;
    const name = currentNames(people)(trip.me);
    const person = people.find(({ tag }) => tag === trip.tag) || people.find(other => other.name === name);
    if (!person || (person.isClaimed && trip.tag)) return;
    if (!person.isClaimed) await this.join(tripId, { tag: person.tag });
    else this.adopt(tripId, (await this.identify(tripId, trip.member)) || { tag: person.tag, name: person.name });
  }

  #peopleOf(tripId) {
    return this.#trips.stateOf(tripId)?.people;
  }

  /** 第一次進這一團就記著，之後要問私人的帳存在哪裡、要不要通知。 */
  #become(tripId, { name, tag, member }) {
    if (!name) throw new ApiError(ErrorKind.REJECTED, '沒有加入成功，請再按一次。');
    const { member: _, ...trip } = this.#trips.find(tripId);
    const isFirst = !trip.me;
    this.#trips.update({
      ...trip,
      me: name,
      ...(tag && { tag }),
      ...(member && { member }),
      ...(isFirst && { first: true, local: trip.local ?? 'ask' })
    });
  }
}
