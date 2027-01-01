import { placeQuery } from './place-query.js';

const queryOfStep = ({ map, label }) => placeQuery(map, label);
const queryOfWish = ({ map, name, city }) => placeQuery(map, [name, city].filter(Boolean).join(' '));

/** 一團的行程和想去的清單在地圖上的位置。今天要用的才問座標，其他的只先確定找得到。 */
export class TripPlaces {
  #places;

  constructor(places) {
    this.#places = places;
  }

  get saved() {
    return this.#places.saved;
  }

  async prepare({ plan, locks, wishes, today }) {
    const steps = [...plan, ...Object.values(locks)].flatMap(day => day.steps);
    await this.#places.find([...steps.map(queryOfStep), ...wishes.map(queryOfWish)]);
    const isTravelling = plan.length > 0 && plan[0].date <= today && today <= plan.at(-1).date;
    const needed = [...(locks[today]?.steps ?? []).map(queryOfStep), ...(isTravelling ? wishes.map(queryOfWish) : [])];
    if (needed.length) await this.#places.locate(needed);
  }

  withPositions(steps) {
    return steps.map(step => this.#describe(step, queryOfStep(step)));
  }

  /** 想去的餐廳和活動：[{ name, position, isFromGoogle }]。 */
  describeWishes(wishes) {
    return wishes.map(wish => this.#describe({ name: wish.name }, queryOfWish(wish)));
  }

  #describe(item, query) {
    const position = this.#places.positionOf(query);
    return {
      ...item,
      ...(position && { position, isFromGoogle: !query.position }),
      ...(this.#places.isMissing(query) && { isUnknownPlace: true })
    };
  }
}
