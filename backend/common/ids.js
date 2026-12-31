/** 前半段是建立的時間，所以可以用字串比大小看新舊。 */
export const newId = (now = Date.now()) => now.toString(36) + Math.random().toString(36).slice(2);
/** 別人猜不到的代號。 */
export const newSecret = () => crypto.randomUUID();
export const idPrefixAt = time => time.toString(36);
