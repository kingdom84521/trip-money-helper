/** Apps Script 不能用 module，所以把 backend/ledger 的檔案合併成一份，貼到試算表的 Apps Script 就能用。 */
import { readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../backend/ledger/', import.meta.url);
const SHARED_LAYERS = ['controllers', 'services', 'lib', 'repositories/shared'];

export const LEDGERS = ['new-trip', 'osaka-kyoto'];

const readLayer = layer =>
  readdirSync(new URL(`${layer}/`, ROOT))
    .filter(name => name.endsWith('.gs'))
    .sort()
    .map(name => readFileSync(new URL(`${layer}/${name}`, ROOT), 'utf8'));

/** ledger 是要用哪一種試算表，見 backend/ledger/repositories/README.md。 */
export const bundleLedger = ledger =>
  [...SHARED_LAYERS.flatMap(readLayer), readFileSync(new URL(`repositories/${ledger}.gs`, ROOT), 'utf8')].join('\n');
