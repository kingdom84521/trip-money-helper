import { registerHooks } from 'node:module';

/** 讓 Node 讀得懂 Worker 的程式：「cloudflare:workers」只有在 Cloudflare 上才有。 */
const SOURCE = 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';

registerHooks({
  resolve: (name, context, next) =>
    name === 'cloudflare:workers'
      ? { url: `data:text/javascript,${encodeURIComponent(SOURCE)}`, shortCircuit: true }
      : next(name, context)
});
