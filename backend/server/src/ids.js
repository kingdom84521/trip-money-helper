/** 猜不到的代號，用在通行碼和每一筆寫入。 */
export const createId = () => crypto.randomUUID().replaceAll('-', '');
