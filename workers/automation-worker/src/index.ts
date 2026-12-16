import { cron } from './cron';
import { geoGenerator } from './geo-generator';
import { gscFetch } from './gsc-fetch';
import { ruleEngine } from './rule-engine';
import { taskExport } from './task-export';
import { geoScore } from './geo-score';

interface Env {
  DATA_BUCKET: R2Bucket;
  GSC_CLIENT_ID?: string;
  GSC_CLIENT_SECRET?: string;
  GSC_REFRESH_TOKEN?: string;
  AUTOMATION_SECRET?: string;
}

// Every HTTP endpoint writes to / reads from the olagoon-data R2 bucket, so
// they must never be public. Two layers:
//   1. AUTOMATION_SECRET (Worker secret) — required as a Bearer token. When
//      the secret is missing the HTTP fetch handler is disabled outright and
//      only the cron trigger (which needs no auth) keeps working.
//   2. Timing-safe comparison against the configured secret.
function isAuthorized(request: Request, env: Env): boolean {
  if (!env.AUTOMATION_SECRET) return false;
  const provided = request.headers.get('Authorization') || '';
  const expected = `Bearer ${env.AUTOMATION_SECRET}`;
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/automation/, '') || '/';

    // Without AUTOMATION_SECRET there is nothing to authenticate against —
    // disable the HTTP surface entirely (cron still runs via scheduled()).
    if (!env.AUTOMATION_SECRET) {
      return json({ error: 'Not found' }, 404);
    }
    if (!isAuthorized(request, env)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    try {
      switch (path) {
        case '/run':
          return await cron(env);
        case '/geo-generate':
          return await geoGenerator(env);
        case '/gsc-fetch':
          return await gscFetch(env);
        case '/rules/run':
          return await ruleEngine(env);
        case '/tasks/export':
          return await taskExport(request, env);
        case '/geo/score':
          return await geoScore(env);
        default:
          return json(
            {
              error: 'Not found',
              endpoints: ['/run', '/geo-generate', '/gsc-fetch', '/rules/run', '/tasks/export', '/geo/score'],
            },
            404
          );
      }
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Internal error' }, 500);
    }
  },

  // Cloudflare Cron Trigger (daily 02:00)
  async scheduled(_event: unknown, env: Env, _ctx: unknown): Promise<void> {
    await cron(env);
  },
};
