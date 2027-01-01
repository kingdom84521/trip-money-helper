import { DurableObject } from 'cloudflare:workers';
import { Seats } from './seats.js';

/** 整個網站只有一個門口，所以人數算得準。只記在記憶體裡：重新啟動的話，還在用的人一分鐘內都會再回報一次。 */
export class Door extends DurableObject {
  #seats;

  constructor(ctx, env) {
    super(ctx, env);
    this.#seats = new Seats({ limit: env.SEAT_LIMIT });
  }

  take(id, isInside) {
    return this.#seats.take(id, isInside);
  }
}
