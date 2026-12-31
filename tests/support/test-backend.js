import { IDBFactory } from 'fake-indexeddb';
import { createBackend } from '../../backend/personal/index.js';
import { FakeServices } from './fake-services.js';

const TOKEN_SECONDS = 3600;
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

class MemoryStorage {
  getItem(key) {
    return Object.hasOwn(this, key) ? this[key] : null;
  }
  setItem(key, value) {
    this[key] = String(value);
  }
  removeItem(key) {
    delete this[key];
  }
}

function fakeWindow(services) {
  const oauth2 = {
    initTokenClient: options => ({
      requestAccessToken: () => options.callback({ access_token: 'token', expires_in: TOKEN_SECONDS, scope: SCOPE })
    })
  };
  return {
    fetch: services.fetch,
    localStorage: new MemoryStorage(),
    indexedDB: new IDBFactory(),
    navigator: { onLine: true },
    location: { hash: '', origin: 'https://example.com', pathname: '/' },
    history: { replaceState() {} },
    google: { accounts: { oauth2 } }
  };
}

/** 一支手機。時間可以用 setTime 改。 */
export function createPhone(services = new FakeServices(), start = '2027-02-23T10:12:00') {
  const window = fakeWindow(services);
  let now = Date.parse(start);
  const phone = {
    services,
    window,
    setTime: text => {
      now = Date.parse(text);
    },
    reopen: () => {
      phone.api = createBackend({ window, now: () => now });
      return phone.api;
    }
  };
  phone.reopen();
  return phone;
}
