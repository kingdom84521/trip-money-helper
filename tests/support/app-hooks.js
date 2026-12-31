import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { After, AfterAll, Before, BeforeAll, setDefaultTimeout } from '@cucumber/cucumber';
import { launch, openPhone, shutDown } from './app.js';
import { FakeServices } from './fake-services.js';

const NOW = '2027-02-23T10:12:00+08:00';
const FAILURES = new URL('../failures/', import.meta.url).pathname;
setDefaultTimeout(30_000);

const isAppRun = !process.argv.join(' ').includes('not @app');

BeforeAll(async () => {
  if (isAppRun) await launch();
});
AfterAll(shutDown);

Before({ tags: '@app' }, function () {
  this.services = new FakeServices();
  this.time = NOW;
  this.phones = {};
  /** 換到某個人的手機，沒有就開一支。 */
  this.usePhone = async (name, options = {}) => {
    this.phones[name] ||= await openPhone(this.services, { time: this.time, prepare: this.prepare, ...options });
    this.app = this.phones[name].page;
    this.phone = this.phones[name];
    return this.app;
  };
});

After({ tags: '@app' }, async function ({ result, pickle }) {
  const phones = Object.values(this.phones);
  if (result.status === 'FAILED' && this.app) {
    mkdirSync(FAILURES, { recursive: true });
    await this.app.screenshot({ path: `${FAILURES}${pickle.name}.png` }).catch(() => {});
    this.log(
      await this.app
        .locator('#app')
        .innerText()
        .catch(() => '')
    );
  }
  const errors = phones.flatMap(phone => phone.errors);
  await Promise.all(phones.map(phone => phone.context.close()));
  assert.deepEqual(errors, [], '畫面上有程式錯誤');
  assert.deepEqual(this.services.unknown, [], '連到了不認得的地方');
});
