import { RECORDS } from '../models/records.js';
import { SOURCES } from '../models/sources.js';
import { SheetsDriver } from './sheets-driver.js';

/** MikroORM 的設定。改了 Model 要執行 npm run orm:compile，因為 Cloudflare 不能在執行的時候產生程式。 */
export const OPTIONS = {
  entities: [...RECORDS, ...SOURCES],
  driver: SheetsDriver,
  dbName: 'google-sheets',
  metadataCache: { enabled: false }
};
