import { RequestError } from './errors.js';
export { Door } from './door.js';
export { TripRoom } from './trip-room.js';

const room = (env, id) => env.TRIPS.get(env.TRIPS.idFromName(id));
const randomId = () => crypto.randomUUID().replaceAll('-', '');

const text = (value, problem) => {
  const clean = String(value ?? '').trim();
  if (!clean || clean.length > 2000) throw new RequestError(problem);
  return clean;
};

const ACTIONS = {
  async create(env, { code, title }) {
    const [id, key] = [randomId(), randomId()];
    const details = { code: text(code, '還沒連接 Google。'), title: text(title, '請填名稱。'), key };
    const answer = await room(env, id).create(details);
    return answer.error ? answer : { value: { ...answer.value, id, key } };
  },
  members: (env, { id, key }) => room(env, text(id, '網址不完整。')).members(key),
  join: (env, { id, key, name }) => room(env, text(id, '網址不完整。')).join(key, text(name, '請填你的名字。'))
};

async function takeSeat(request, env) {
  const { id, isInside } = await request.json();
  const door = env.DOOR.get(env.DOOR.idFromName('door'));
  return { value: await door.take(text(id, '網站的版本太舊了，請重新整理。'), isInside === true) };
}

async function run(request, env) {
  if (request.method === 'POST' && new URL(request.url).pathname === '/seats') return takeSeat(request, env);
  const action = new URL(request.url).pathname.replace('/trial/', '');
  if (request.method !== 'POST' || !Object.hasOwn(ACTIONS, action)) return { error: '沒有這個功能。', status: 404 };
  return ACTIONS[action](env, await request.json());
}

export default {
  async fetch(request, env) {
    const {
      value,
      error,
      status = 200
    } = await run(request, env).catch(problem => {
      if (!problem.status) console.error(problem.stack);
      return { error: problem.status ? problem.message : '後端出錯了，請再試一次。', status: problem.status || 500 };
    });
    return Response.json(error ? { error } : { value }, { status, headers: { 'Access-Control-Allow-Origin': env.SITE_ORIGIN } });
  }
};
