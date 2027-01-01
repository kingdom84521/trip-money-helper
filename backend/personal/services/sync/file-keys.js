/** 每一份檔案用什麼代號認。公開的那一份後面多一個 :open。 */
const KEY_LENGTH = 10;

export const privateKey = trip => (trip.solo ? trip.id : trip.id.slice(-KEY_LENGTH));
export const publicKey = trip => `${trip.id}:open`;
/** 一起的團大家共用的那一份，只有開團的人有。 */
export const groupKey = trip => `${privateKey(trip)}:group`;
export const fileKey = (trip, isPublic) => (isPublic ? publicKey(trip) : privateKey(trip));

/** 哪一團的哪一頁，記在手機裡用的。 */
export const tabKey = (trip, part) => [trip.id, part].filter(Boolean).join(':');
/** 寫在分頁上的標記用的。 */
export const markId = (trip, part) => [privateKey(trip), part].filter(Boolean).join(':');
