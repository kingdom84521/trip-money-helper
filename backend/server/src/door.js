import { DurableObject } from 'cloudflare:workers';
import { createPushKeys } from './push/web-push.js';
import { Seats } from './seats.js';

/**
 * 整個網站只有一個門口，所以人數算得準。人數只記在記憶體裡：重新啟動的話，還在用的人一分鐘內都會再回報一次。
 * 送通知用的鑰匙也放在這裡，全部的團共用一把，一支手機參加好幾團才都收得到。
 */
export class Door extends DurableObject {
  #seats;

  constructor(ctx, env) {
    super(ctx, env);
    this.#seats = { solo: new Seats({ limit: env.SOLO_LIMIT }), group: new Seats({ limit: env.GROUP_LIMIT }) };
  }

  /** using 是現在打開的團是哪一種，solo（自己記帳）或 group（一起記帳），都沒有就是空的。回傳兩種各自的情況。 */
  take(id, { using, isInside }) {
    const answers = Object.entries(this.#seats).map(([kind, seats]) => [
      kind,
      kind === using ? seats.take(id, isInside) : seats.look(id)
    ]);
    return Object.fromEntries(answers);
  }

  pushKeys() {
    return this.ctx.blockConcurrencyWhile(async () => {
      const known = await this.ctx.storage.get('pushKeys');
      if (known) return known;
      const keys = await createPushKeys();
      await this.ctx.storage.put('pushKeys', keys);
      return keys;
    });
  }
}

export const doorOf = env => env.DOOR.get(env.DOOR.idFromName('door'));
