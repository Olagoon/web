/* eslint-disable @typescript-eslint/no-explicit-any */
interface Env {
  AI: { run: (model: string, inputs: any) => Promise<any> };
  VECTORIZE: { query: (vector: number[], opts?: any) => Promise<any> };
  EMBED_TOKEN?: string;
}

const AI_GATEWAY = '@cf/baai/bge-base-en-v1.5';
const LLM_MODEL = '@cf/meta/llama-3.2-3b-instruct';

const CORS = {
  'Access-Control-Allow-Origin': 'https://olagoon.com',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const MAX_QUESTION_CHARS = 2000;
const MAX_HISTORY_MESSAGES = 10;
const MAX_HISTORY_CHARS = 60_000; // total budget across the sanitized history

// Best-effort in-memory rate limit (per isolate). Cuts burst abuse; durable
// enforcement should additionally use a Cloudflare Rate Limiting rule on
// /api/chat*, /api/ask*, /api/search*.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 20;
const rateHits = new Map<string, number[]>();

function isRateLimited(ip: string, now = Date.now()): boolean {
  if (!ip) return false;
  const hits = (rateHits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) {
    rateHits.set(ip, hits);
    return true;
  }
  hits.push(now);
  rateHits.set(ip, hits);
  if (rateHits.size > 5000) {
    for (const [key, times] of rateHits) {
      if (times.every((t) => now - t >= RATE_WINDOW_MS)) rateHits.delete(key);
    }
  }
  return false;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

// --- Input validation ---------------------------------------------------------------

/** Accepts a user question: non-strings are rejected, length is capped. */
export function sanitizeQuestion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const q = raw.trim();
  if (!q || q.length > MAX_QUESTION_CHARS) return null;
  return q;
}

/**
 * Accepts a chat history array and returns only safe entries: string content of
 * bounded length, roles restricted to 'user' | 'assistant'. Anything else
 * (system/tool roles, injection attempts, oversized payloads) is dropped, and
 * the total history budget is enforced oldest-first.
 */
export function sanitizeHistory(raw: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(raw)) return [];
  const cleaned: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const entry of raw) {
    if (cleaned.length >= MAX_HISTORY_MESSAGES) break;
    const role = (entry as any)?.role;
    const content = (entry as any)?.content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
      cleaned.push({ role, content: content.slice(0, MAX_QUESTION_CHARS) });
    }
  }
  // Enforce the total character budget from the newest messages backwards.
  let budget = MAX_HISTORY_CHARS;
  const result: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (cleaned[i].content.length > budget) break;
    budget -= cleaned[i].content.length;
    result.unshift(cleaned[i]);
  }
  return result;
}

/** B2B signals switch the advisor from consumer-product mode to commercial mode. */
const B2B_INTENT_RE =
  /\b(quote|quotation|oem|odm|wholesale|bulk|distributor|dealer|reseller|manufactur\w*|private label|custom logo|customiz\w*|partnership|b2b|become an? (agent|partner))\b/i;

export function isB2BIntent(question: string): boolean {
  return B2B_INTENT_RE.test(question);
}

// --- Grounded prompt builders ---------------------------------------------------------

function consumerSystemPrompt(context: string): string {
  return `You are the OLagoon product advisor for olagoon.com — an inflatable pool brand for homes and families.

Answer the customer's question about OLagoon products (sizes, setup, filtration, materials, use cases, maintenance) using ONLY the verified context below. If the context does not contain the answer, say honestly that you cannot confirm that detail and point the customer to https://olagoon.com/ or the contact page — never guess specifications, prices, pressure ratings, or certifications.

When you recommend a product, name the model and mention the relevant specification from the context. Keep answers concise and practical.

Context:
${context || '(no verified product context retrieved)'}`;
}

function b2bSystemPrompt(context: string): string {
  return `You are the OLagoon commercial assistant for olagoon.com, supporting B2B inquiries (OEM/ODM, wholesale, distribution, customization).

Use ONLY the verified context below for product facts. If the context does not contain the answer, say you cannot confirm and invite the customer to request a formal quote via the contact form at https://olagoon.com/contact/ — never invent specifications, MOQs, prices, lead times, or certifications.

Qualify the inquiry (product line, target market, expected volume, customization needs), recommend specific models when the context supports it, and close with a clear next step (quote request or consultation).

Context:
${context || '(no verified product context retrieved)'}`;
}

export function buildSystemPrompt(question: string, context: string): string {
  return isB2BIntent(question) ? b2bSystemPrompt(context) : consumerSystemPrompt(context);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, '') || '/';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const ip = request.headers.get('cf-connecting-ip') || '';
    if (isRateLimited(ip)) {
      return json({ error: 'Rate limit exceeded — please try again shortly.' }, 429);
    }

    try {
      switch (path) {
        case '/chat':
          return await handleChat(request, env);
        case '/ask':
          return await handleAsk(request, env);
        case '/search':
          return await handleSearch(request, env);
        case '/embed':
          return await handleEmbed(request, env);
        case '/quota':
        case '/ai/quota':
          return handleQuota();
        case '/sitemap':
        case '/ai/sitemap':
          return handleSitemap();
        default:
          return json({ error: 'Not found' }, 404);
      }
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Internal error' }, 500);
    }
  },
};

async function embed(text: string, env: Env): Promise<number[]> {
  const result = await env.AI.run(AI_GATEWAY, { text: [text] });
  return result.data?.[0] || result[0] || [];
}

async function readJsonBody(request: Request): Promise<any | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function handleChat(request: Request, env: Env): Promise<Response> {
  const body = await readJsonBody(request);
  const question = sanitizeQuestion(body?.question);
  if (!question) return json({ error: 'Valid question required (max 2000 chars)' }, 400);
  const history = sanitizeHistory(body?.history);

  const queryEmbedding = await embed(question, env);
  const vectorResults = await env.VECTORIZE.query(queryEmbedding, { topK: 5, returnVectors: false });
  const context = (vectorResults?.matches || [])
    .map((m: any) => m.metadata?.text || '')
    .filter(Boolean)
    .join('\n');

  const system = buildSystemPrompt(question, context);
  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: question }];

  const response = await env.AI.run(LLM_MODEL, { messages, stream: false });
  return json({ answer: (response as any).response || '', context });
}

async function handleAsk(request: Request, env: Env): Promise<Response> {
  const body = await readJsonBody(request);
  const question = sanitizeQuestion(body?.question);
  if (!question) return json({ error: 'Valid question required (max 2000 chars)' }, 400);
  const history = sanitizeHistory(body?.history);

  const queryEmbedding = await embed(question, env);
  const vectorResults = await env.VECTORIZE.query(queryEmbedding, { topK: 10, returnVectors: false });
  const matches = (vectorResults?.matches || []).map((m: any) => ({
    score: m.score,
    text: m.metadata?.text?.slice(0, 500),
    url: m.metadata?.url,
    title: m.metadata?.title,
  }));

  const context = matches.map((m: any) => `[${m.title}](${m.url}): ${m.text}`).join('\n\n');

  const basePrompt = buildSystemPrompt(question, context);
  const system = `${basePrompt}

Grounding rules:
1. Base every product claim on the retrieved sources above; cite the page title when you use a fact.
2. If a source includes a URL, prefer mentioning it so the customer can open the product page.
3. If the sources are empty or irrelevant, do not guess — offer the product catalog (https://olagoon.com/) and contact options (https://olagoon.com/contact/).`;

  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: question }];

  const response = await env.AI.run(LLM_MODEL, { messages, stream: false });
  return json({ answer: (response as any).response || '', matches });
}

async function handleSearch(request: Request, env: Env): Promise<Response> {
  const body = await readJsonBody(request);
  const query = sanitizeQuestion(body?.query);
  if (!query) return json({ error: 'Valid query required (max 2000 chars)' }, 400);

  const queryEmbedding = await embed(query, env);
  const vectorResults = await env.VECTORIZE.query(queryEmbedding, { topK: 20, returnVectors: false });
  const results = (vectorResults?.matches || []).map((m: any) => ({
    score: m.score,
    title: m.metadata?.title || '',
    url: m.metadata?.url || '',
    snippet: m.metadata?.text?.slice(0, 300) || '',
  }));

  return json({ results });
}

// Embedding generation is an internal maintenance capability. When EMBED_TOKEN
// is configured the endpoint requires it as a Bearer token; when it is not, the
// endpoint is disabled outright so the public site cannot burn Workers AI quota.
async function handleEmbed(request: Request, env: Env): Promise<Response> {
  if (!env.EMBED_TOKEN) {
    return json({ error: 'Not found' }, 404);
  }
  const auth = request.headers.get('Authorization') || '';
  if (auth !== `Bearer ${env.EMBED_TOKEN}`) {
    return json({ error: 'Unauthorized' }, 401);
  }
  const body = await readJsonBody(request);
  const text = typeof body?.text === 'string' ? body.text.slice(0, 50_000) : '';
  if (!text.trim()) return json({ error: 'Text required' }, 400);

  const vectors = await embed(text, env);
  return json({ vectors, dimensions: vectors.length });
}

function handleQuota(): Response {
  return json({ status: 'ok', provider: 'workers-ai', quota: 'usage-based' });
}

function handleSitemap(): Response {
  const baseUrl = 'https://olagoon.com';
  return json({
    pages: [
      `${baseUrl}/en/`,
      `${baseUrl}/fr/`,
      `${baseUrl}/de/`,
      `${baseUrl}/es/`,
      `${baseUrl}/pt/`,
      `${baseUrl}/ar/`,
      `${baseUrl}/it/`,
      `${baseUrl}/ru/`,
      `${baseUrl}/pl/`,
      `${baseUrl}/nl/`,
      `${baseUrl}/sv/`,
      `${baseUrl}/no/`,
      `${baseUrl}/el/`,
      `${baseUrl}/tr/`,
      `${baseUrl}/fi/`,
      `${baseUrl}/cs/`,
      `${baseUrl}/da/`,
      `${baseUrl}/ro/`,
      `${baseUrl}/th/`,
      `${baseUrl}/hr/`,
      `${baseUrl}/hu/`,
      `${baseUrl}/sk/`,
      `${baseUrl}/bg/`,
      `${baseUrl}/sl/`,
      `${baseUrl}/sr/`,
      `${baseUrl}/id/`,
      `${baseUrl}/he/`,
      `${baseUrl}/ms/`,
      `${baseUrl}/lt/`,
      `${baseUrl}/lv/`,
      `${baseUrl}/et/`,
      `${baseUrl}/tl/`,
    ],
  });
}
