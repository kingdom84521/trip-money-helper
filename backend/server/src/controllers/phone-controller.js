import { RequestError } from '../errors.js';

/** 手機通知的事，不會改到帳。 */
export const PHONE_ACTIONS = {
  webSavePhone: ({ people, phones }, name, subscription) => phones.add(people.tagOf(people.currentName(name)), subscription),

  webRemovePhone: ({ phones }, endpoint) => phones.remove(String(endpoint)),

  async webTestPush({ people, phones }, name) {
    const message = { title: '通知可以用了', body: '有人給你錢的時候，會像這樣通知你。' };
    const { status, codes } = await phones.notify(people.tagOf(people.currentName(name)), message);
    if (status !== 'sent')
      throw new RequestError(`沒有送出去（${codes.join('、') || '這個人還沒有允許通知'}）。請關掉通知，再重新允許一次。`);
  }
};
