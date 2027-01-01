const NAME = 'places';

/** 問過 Google 地圖的地點：{ 地點: { position, until } 或 { isMissing } }。座標過了 until 就要刪掉。 */
export class PlaceRepository {
  #database;

  constructor(database) {
    this.#database = database;
  }

  all() {
    return this.#database.read(NAME, {});
  }

  save(places) {
    this.#database.write(NAME, places);
  }
}
