import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grants } from '../../backend/server/src/google/grants.js';
import { SignIn } from '../../backend/server/src/google/sign-in.js';
import { Vault } from '../../backend/server/src/google/vault.js';
import { openGroup } from '../support/fake-group.js';

/** 使用者的 Google 授權：加密後放在他自己的手機，只有後端解得開。 */
const ENV = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', TOKEN_URL: 'https://token' };

function setUp({ secret = ENV.GOOGLE_CLIENT_SECRET, answers = {} } = {}) {
  const asked = [];
  const fetch = async (url, { body }) => {
    const fields = Object.fromEntries(body);
    asked.push(fields);
    const normal = { access_token: `token-${asked.length}`, refresh_token: 'forever', expires_in: 3600 };
    return Response.json(answers[fields.grant_type] ?? normal);
  };
  return { asked, grants: new Grants({ signIn: new SignIn(ENV, fetch), vault: new Vault(secret) }) };
}

test('連接一次，之後用手機上加密過的授權就能換新的權限', async () => {
  const { asked, grants } = setUp();
  const { token, seconds, grant } = await grants.connect('code', 'https://site');
  assert.deepEqual([token, seconds, asked[0].redirect_uri], ['token-1', 3600, 'https://site']);
  assert(!grant.includes('forever') && !atob(grant.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')).includes('forever'));
  assert.equal((await grants.renew(grant)).token, 'token-2');
  assert.equal(asked[1].refresh_token, 'forever');
});

test('別的後端解不開，改過的也解不開', async () => {
  const { grant } = await setUp().grants.connect('code');
  await assert.rejects(setUp({ secret: '別的' }).grants.renew(grant), /重新連接 Google/);
  await assert.rejects(setUp().grants.renew(`${grant.slice(0, -4)}AAAA`), /重新連接 Google/);
  await assert.rejects(setUp().grants.renew('亂寫的'), /重新連接 Google/);
});

test('Google 說授權不能用了，就說要重新連接', async () => {
  const { grants } = setUp({ answers: { refresh_token: { error: 'invalid_grant' } } });
  const { grant } = await grants.connect('code');
  await assert.rejects(grants.renew(grant), error => error.status === 409 && /重新連接 Google/.test(error.message));
});

test('存在後端的團不會直接寫著授權', async () => {
  const { storage } = await openGroup();
  const { grant } = storage.data.get('group');
  assert(!Buffer.from(grant.data).includes('grant'));
  assert.equal(await new Vault('測試').unlock(grant), 'grant');
});
