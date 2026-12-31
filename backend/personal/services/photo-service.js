import { idPrefixAt } from '../../common/ids.js';
import { ApiError, ErrorKind } from '../../common/api-error.js';
import { photosOf } from '../domain/purchase.js';
import { privateKey } from './sync/file-keys.js';

const MS_PER_DAY = 86_400_000;

/** 代購的圖片。存在這支手機；有連接 Google 的團，也會存到自己的雲端硬碟，換手機時從那裡讀回來。 */
export class PhotoService {
  #photos;
  #drive;
  #account;
  #purchases;
  #trips;
  #createId;
  #clock;
  #missing = new Set(); // 這支手機沒有、所以存不上去的，由加的那支手機存

  constructor({ photos, drive, account, purchases, trips, createId, clock }) {
    this.#photos = photos;
    this.#drive = drive;
    this.#account = account;
    this.#purchases = purchases;
    this.#trips = trips;
    this.#createId = createId;
    this.#clock = clock;
  }

  async add(blob) {
    const id = this.#createId();
    try {
      await this.#photos.put(id, blob);
    } catch {
      throw new ApiError(ErrorKind.REJECTED, '這支手機存不下圖片。');
    }
    return { id };
  }

  /** 手機裡沒有就從雲端硬碟拿。都沒有就是 null。 */
  async read({ id, file }) {
    const kept = await this.#photos.get(id);
    if (kept || !file || (this.#account.get().until || 0) < this.#clock.now()) return kept || null;
    try {
      const blob = await this.#drive.downloadPhoto(file);
      this.#photos.put(id, blob).catch(() => {}); // 存不下就每次重新下載
      return blob;
    } catch {
      return null;
    }
  }

  /** 手機上的馬上刪，雲端硬碟的下次同步時丟到垃圾桶。 */
  discard(list) {
    if (!list.length) return;
    list.forEach(({ id }) => this.#photos.remove(id));
    this.#trashLater(list.map(({ file }) => file).filter(Boolean));
  }

  hasWaiting() {
    return this.#waiting().length > 0;
  }

  async upload() {
    await this.#trashDiscarded();
    for (const { trip, purchase, photo } of this.#waiting()) {
      const blob = await this.#photos.get(photo.id);
      if (!blob) {
        this.#missing.add(photo.id);
        continue;
      }
      const file = await this.#drive.uploadPhoto(blob, {
        name: `${purchase.name || '代購'}.jpg`,
        folder: await this.#folderOf(trip)
      });
      this.#remember(purchase.id, photo.id, file);
    }
  }

  /** 選了圖片但是沒有按「記下來」的，隔天清掉。 */
  async cleanUp() {
    const used = new Set(
      this.#purchases
        .all()
        .flatMap(photosOf)
        .map(({ id }) => id)
    );
    const yesterday = idPrefixAt(this.#clock.now() - MS_PER_DAY);
    const ids = await this.#photos.ids();
    await Promise.all(ids.filter(id => !used.has(id) && id < yesterday).map(id => this.#photos.remove(id)));
  }

  #waiting() {
    const synced = this.#trips.all().filter(trip => !trip.local && (trip.solo || trip.me));
    return synced.flatMap(trip =>
      this.#purchases.forTrip(trip.id).flatMap(purchase =>
        photosOf(purchase)
          .filter(photo => !photo.file && !this.#missing.has(photo.id))
          .map(photo => ({ trip, purchase, photo }))
      )
    );
  }

  /** 存的時候那一樣可能剛好被刪掉，就把雲端的也丟掉。 */
  #remember(purchaseId, photoId, file) {
    const purchase = this.#purchases.find(purchaseId);
    if (!purchase || !photosOf(purchase).some(({ id }) => id === photoId)) {
      this.#trashLater([file]);
      return;
    }
    const withFile = item => ({
      ...item,
      photos: (item.photos || []).map(photo => (photo.id === photoId ? { ...photo, file } : photo))
    });
    this.#purchases.save({ ...withFile(purchase), ...(purchase.wishes && { wishes: purchase.wishes.map(withFile) }) });
  }

  #trashLater(files) {
    this.#account.update(({ photosGone }) => ({ photosGone: [...photosGone, ...files] }));
  }

  async #trashDiscarded() {
    for (const file of this.#account.get().photosGone) {
      try {
        await this.#drive.trash(file);
      } catch (error) {
        if (error.kind !== ErrorKind.NOT_FOUND) throw error;
      }
      this.#account.update(({ photosGone }) => ({ photosGone: photosGone.filter(other => other !== file) }));
    }
  }

  async #folderOf(trip) {
    const key = privateKey(trip);
    const known = this.#account.get().folders[key];
    if (known && !(await this.#drive.isGone(known))) return known;
    const folder = await this.#drive.photoFolder(key, `${trip.title} 代購圖片`);
    this.#account.update(({ folders }) => ({ folders: { ...folders, [key]: folder } }));
    return folder;
  }
}
