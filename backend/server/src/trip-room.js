import { DurableObject } from 'cloudflare:workers';
import { Google } from './google.js';
import { Trip } from './trip.js';
import { Vault } from './vault.js';

/** Cloudflare 幫每一團保留的一個房間。裡面的事都交給 Trip。 */
export class TripRoom extends DurableObject {
  #trip;

  constructor(ctx, env) {
    super(ctx, env);
    this.#trip = new Trip({ storage: ctx.storage, google: new Google(env), vault: new Vault(env.GOOGLE_CLIENT_SECRET) });
  }

  // 錯誤跨過房間時只剩下訊息，所以先變成資料再傳
  create(details) {
    return answer(() => this.#trip.create(details));
  }

  members(key) {
    return answer(() => this.#trip.members(key));
  }

  join(key, name) {
    return answer(() => this.#trip.join(key, name));
  }
}

const answer = work =>
  work().then(
    value => ({ value }),
    error => {
      if (!error.status) console.error(error.stack);
      return { error: error.status ? error.message : '後端出錯了，請再試一次。', status: error.status || 500 };
    }
  );
