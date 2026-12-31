import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { bundleLedger, LEDGERS } from './tools/bundle-ledger.js';

const PUBLIC = new URL('./frontend/public/', import.meta.url);
const WORKER = new URL('./frontend/src/app/service-worker.js', import.meta.url);
/** 沒有網路也要打得開的，其他的（說明書、隱私權說明）要看再下載。 */
const OFFLINE_PUBLIC = /^(icons|templates)\/|\.webmanifest$/;

/** 版本就是最後一次改的日期。 */
const version = execSync('git log -1 --format=%cd --date=format:%Y/%m/%d', { encoding: 'utf8' }).trim();

const publicFiles = () =>
  readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => `${entry.parentPath}/${entry.name}`.split('/frontend/public/')[1].replace(/^\/+/, ''))
    .filter(name => OFFLINE_PUBLIC.test(name));

/** 把 build 出來的每一個檔案寫進 sw.js，沒有網路時才打得開。sw.js 的網址不能變，以前安裝過的才會更新。 */
const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', ...Object.keys(bundle).filter(name => !name.endsWith('.html')), ...publicFiles()];
    const source = readFileSync(WORKER, 'utf8').replace('__PRECACHE_FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  }
});

/** 一起的團要貼到 Apps Script 的程式，合併成一份放在網站上，照著說明複製就好。 */
const ledgerScripts = () => ({
  name: 'ledger-scripts',
  apply: 'build',
  generateBundle() {
    LEDGERS.forEach(ledger =>
      this.emitFile({ type: 'asset', fileName: `apps-script/${ledger}.gs`, source: bundleLedger(ledger) })
    );
  }
});

export default defineConfig({
  root: 'frontend',
  base: './', // 網站放在 /trip-money-helper/ 底下
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: '../dist', emptyOutDir: true, target: ['safari16', 'chrome111'] },
  plugins: [serviceWorker(), ledgerScripts()]
});
