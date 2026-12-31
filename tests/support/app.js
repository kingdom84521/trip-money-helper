import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium, webkit } from 'playwright';

/** 真的瀏覽器跑 build 好的 app，外部的服務都換成假的。 */
const DIST = new URL('../../dist', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.md': 'text/plain',
  '.gs': 'text/plain'
};
const SCREEN = { width: 390, height: 844 };
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SIGN_IN = `window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken(){setTimeout(()=>o.callback({access_token:'token',expires_in:36000,scope:'${SCOPE}'}),10)}})}}}`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const IS_WEBKIT = process.env.BROWSER === 'webkit';

let browser = null;
let server = null;

export async function startServer(root = DIST) {
  const http = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const name = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
    try {
      response
        .writeHead(200, { 'Content-Type': TYPES[extname(name)] || 'application/octet-stream' })
        .end(await readFile(root + decodeURIComponent(name)));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${http.address().port}/`, close: () => http.close() };
}

export async function launch() {
  server = await startServer();
  const { CHROME_PATH } = process.env;
  browser = IS_WEBKIT ? await webkit.launch() : await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH } : {});
}

export async function shutDown() {
  await browser?.close();
  server?.close();
}

export const getBrowser = () => browser;

async function connectFakes(context, services) {
  await context.route('https://accounts.google.com/**', route =>
    route.fulfill({ contentType: 'text/javascript', body: SIGN_IN })
  );
  await context.route(
    url => services.handles(url.href),
    async route => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      try {
        const { status, json } = services.handle(request.url(), request.method(), request.postData());
        return await route.fulfill({ status, headers: CORS, json });
      } catch (error) {
        if (error.message !== 'Failed to fetch') services.unknown.push(error.message);
        return route.abort();
      }
    }
  );
}

/** 一支手機。seed 是一開始 localStorage 裡的東西；platform 是電腦的話就會被擋下來。 */
export async function openPhone(
  services,
  { time, seed = {}, platform = IS_WEBKIT ? 'iPhone' : 'Linux armv81', position = null, url = server.url } = {}
) {
  const context = await browser.newContext({
    viewport: SCREEN,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(url).origin, localStorage: Object.entries(seed).map(([name, value]) => ({ name, value })) }]
    },
    serviceWorkers: 'block',
    permissions: position ? ['geolocation'] : [],
    ...(position && { geolocation: position })
  });
  await context.addInitScript(name => {
    Object.defineProperty(navigator, 'platform', { get: () => name });
    navigator.share = async ({ text }) => {
      window.sharedText = text;
    };
  }, platform);
  await connectFakes(context, services);
  const page = await context.newPage();
  if (time) await page.clock.setFixedTime(new Date(time));
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  page.on(
    'console',
    message =>
      message.type() === 'error' && !/Failed to load resource|net::ERR/.test(message.text()) && errors.push(message.text())
  );
  return { context, page, errors, url };
}
