/* eslint-disable @typescript-eslint/no-explicit-any */
import { jwtVerify, SignJWT } from 'jose';
import yaml from 'js-yaml';

interface Env {
  SESSION_SECRET?: string;
  GITHUB_TOKEN?: string;
  GITHUB_OWNER?: string;
  GITHUB_REPO?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD_HASH?: string;
}

const SESSION_DURATION = 24 * 60 * 60 * 1000;
const JWT_ISSUER = 'olagoon-admin';
const JWT_AUDIENCE = 'olagoon-admin';

const CORS = {
  'Access-Control-Allow-Origin': 'https://olagoon.com',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

// --- Content-safety configuration -------------------------------------------------
// The CMS may only touch known content locations. Anything outside these prefixes
// (workflows, workers, functions, package.json, app code, ...) is rejected before
// a GitHub API call is ever made.
const ALLOWED_PATH_PREFIXES = [
  'src/config.yaml', // site/branding config edited by /keystatic/branding
  'src/content/news/',
  'src/content/products/',
  'src/data/case-use/',
  'src/data/contact/',
  'src/data/pages/',
  'src/data/post/',
  'src/data/product/',
  'src/data/product-texts/',
  'src/data/site/',
  'src/data/technology/',
];

const ALLOWED_EXTENSIONS = new Set(['yaml', 'yml', 'md', 'mdx', 'json']);
const ALLOWED_BRANCHES = new Set(['main', 'master', 'draft']);
const MAX_CONTENT_CHARS = 1_000_000; // ~1 MB of text before base64 expansion

// --- Login rate limiting (best-effort, per isolate) --------------------------------
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const loginFailures = new Map<string, number[]>();

export function isLoginRateLimited(ip: string, now = Date.now()): boolean {
  if (!ip) return false;
  const hits = (loginFailures.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  loginFailures.set(ip, hits);
  return hits.length >= LOGIN_MAX_FAILURES;
}

export function recordLoginFailure(ip: string, now = Date.now()): void {
  if (!ip) return;
  const hits = (loginFailures.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  hits.push(now);
  loginFailures.set(ip, hits);
}

// --- Path / branch validation -------------------------------------------------------
export function normalizeRepoPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const p = raw.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
  if (!p || p.includes('\0')) return null;
  const segments = p.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return null;
  return p;
}

export function isAllowedPath(path: string): boolean {
  const prefixed = ALLOWED_PATH_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix
  );
  if (!prefixed) return false;
  const dot = path.lastIndexOf('.');
  if (dot <= path.lastIndexOf('/')) return false; // no extension
  return ALLOWED_EXTENSIONS.has(path.slice(dot + 1).toLowerCase());
}

export function isAllowedBranch(branch: unknown): boolean {
  return typeof branch === 'string' && ALLOWED_BRANCHES.has(branch);
}

export function allowedBranchOr(branch: unknown, fallback: string): string | null {
  if (branch === undefined || branch === null || branch === '') return fallback;
  if (typeof branch === 'string' && isAllowedBranch(branch)) return branch;
  return null;
}

// --- Password verification ----------------------------------------------------------
// Supports two stored formats for ADMIN_PASSWORD_HASH:
//   1. pbkdf2$<iterations>$<saltHex>$<hashHex>  — recommended (generate with
//      `node scripts/hash-admin-password.mjs <password>`)
//   2. legacy plaintext — kept so already-configured secrets keep working; rotate
//      to format 1 at the next convenient maintenance window.
export async function verifyAdminPassword(submitted: string, stored: string): Promise<boolean> {
  if (typeof submitted !== 'string' || typeof stored !== 'string' || !stored) return false;
  if (stored.startsWith('pbkdf2$')) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) return false;
    try {
      const salt = hexToBytes(parts[2]);
      const expected = hexToBytes(parts[3]);
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(submitted), 'PBKDF2', false, [
        'deriveBits',
      ]);
      const derived = new Uint8Array(
        await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, expected.length * 8)
      );
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  return submitted === stored;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  if (clean.length === 0 || clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
    throw new Error('invalid hex');
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// --- Helpers -----------------------------------------------------------------------
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
}

function getSecret(env: Env): Uint8Array {
  return new TextEncoder().encode(env.SESSION_SECRET || '');
}

function getSecretStr(env: Env): string {
  return env.SESSION_SECRET || '';
}

// Legacy HMAC token format used by Astro SSR pages (src/lib/auth.ts)
async function createSessionToken(username: string, env: Env): Promise<string> {
  const expiresAt = Date.now() + SESSION_DURATION;
  const payload = `${username}|${expiresAt}`;
  const key = getSecretStr(env);
  const encoder = new TextEncoder();
  const hmacKey = encoder.encode(key);
  const msg = encoder.encode(payload);
  return crypto.subtle
    .importKey('raw', hmacKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    .then((importedKey) => crypto.subtle.sign('HMAC', importedKey, msg))
    .then((sig) => {
      const hmac = Array.from(new Uint8Array(sig))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return btoa(`${payload}|${hmac}`).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/api/auth/login' && request.method === 'POST') {
        return await handleLogin(request, env);
      }
      if (path === '/api/auth/logout') {
        return handleLogout();
      }
      if (path === '/api/auth/change-password') {
        return json(
          {
            success: false,
            error: 'Password can only be changed via wrangler: npx wrangler secret put ADMIN_PASSWORD_HASH',
          },
          400
        );
      }
      if (path.startsWith('/api/admin/')) {
        if (!env.SESSION_SECRET) return json({ error: 'Admin auth not configured' }, 503);
        const session = await authenticate(request, env);
        if (!session) return json({ error: 'Unauthorized' }, 401);
        return await handleAdmin(request, env, path);
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Internal error' }, 500);
    }
  },
};

async function handleLogin(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (isLoginRateLimited(ip)) {
    return json({ error: 'Too many failed attempts — try again later.' }, 429);
  }

  if (!env.SESSION_SECRET || !env.ADMIN_USERNAME || !env.ADMIN_PASSWORD_HASH) {
    console.error('Admin login refused: SESSION_SECRET / ADMIN_USERNAME / ADMIN_PASSWORD_HASH must all be configured');
    return json({ error: 'Admin auth not configured' }, 503);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }
  const username = typeof body?.username === 'string' ? body.username : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  const valid = username === env.ADMIN_USERNAME && (await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH));
  if (!valid) {
    recordLoginFailure(ip);
    return json({ error: 'Invalid credentials' }, 401);
  }

  const jwtToken = await new SignJWT({ role: 'admin', sub: username })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setExpirationTime('24h')
    .sign(getSecret(env));

  const sessionToken = await createSessionToken(username, env);
  const resBody = JSON.stringify({ token: jwtToken, user: { username, role: 'admin' }, success: true });
  const headers = new Headers({ 'Content-Type': 'application/json', ...CORS });
  headers.append(
    'Set-Cookie',
    `ks-admin-session=${sessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`
  );
  headers.append('Set-Cookie', `ks-auth=1; Path=/; Secure; SameSite=Lax; Max-Age=86400`);
  return new Response(resBody, { status: 200, headers });
}

function handleLogout(): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', ...CORS });
  headers.append('Set-Cookie', 'ks-admin-session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  headers.append('Set-Cookie', 'ks-auth=; Path=/; Secure; SameSite=Lax; Max-Age=0');
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}

async function verifySessionCookie(value: string, secret: string): Promise<{ username: string } | null> {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const decoded = atob(base64);
    const parts = decoded.split('|');
    if (parts.length !== 3) return null;
    const [username, expiresAtStr, signature] = parts;
    if (Date.now() > Number(expiresAtStr)) return null;
    const encoder = new TextEncoder();
    const key = encoder.encode(secret);
    const msg = encoder.encode(`${username}|${expiresAtStr}`);
    const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', cryptoKey, msg);
    const hex = Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (hex !== signature) return null;
    return { username };
  } catch {
    return null;
  }
}

async function authenticate(request: Request, env: Env): Promise<{ sub: string; role: string } | null> {
  const auth = request.headers.get('Authorization');
  if (auth?.startsWith('Bearer ')) {
    try {
      const { payload } = await jwtVerify(auth.slice(7), getSecret(env), {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (payload.role !== 'admin' || typeof payload.sub !== 'string') return null;
      return { sub: payload.sub, role: 'admin' };
    } catch {
      return null;
    }
  }
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/(?:^|;\s*)ks-admin-session=([^;]+)/);
  if (match) {
    const result = await verifySessionCookie(match[1], getSecretStr(env));
    if (result) return { sub: result.username, role: 'admin' };
  }
  return null;
}

function repoPathError(): Response {
  return json({ error: 'Path is not allowed' }, 403);
}

function branchError(): Response {
  return json({ error: 'Branch is not allowed' }, 403);
}

async function handleAdmin(request: Request, env: Env, path: string): Promise<Response> {
  const token = env.GITHUB_TOKEN;
  if (!token) return json({ error: 'GitHub token not configured' }, 500);

  const owner = env.GITHUB_OWNER || 'olagoon';
  const repo = env.GITHUB_REPO || 'official';
  const api = `https://api.github.com/repos/${owner}/${repo}`;

  if (path === '/api/admin/list' && request.method === 'GET') {
    const dir = normalizeRepoPath(urlParam(request, 'dir') || 'src/content/news');
    if (!dir || !isAllowedPath(dir)) return repoPathError();
    const res = await fetch(`${api}/contents/${dir}`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin' },
    });
    const data = await res.json();
    return json(data);
  }

  if (path === '/api/admin/read' && request.method === 'GET') {
    const filePath = normalizeRepoPath(urlParam(request, 'path'));
    if (!filePath || !isAllowedPath(filePath)) return repoPathError();
    const branch = allowedBranchOr(urlParam(request, 'branch'), 'main');
    if (!branch) return branchError();
    const format = urlParam(request, 'format');
    const readUrl = `${api}/contents/${filePath}${branch !== 'main' ? `?ref=${branch}` : ''}`;
    const res = await fetch(readUrl, { headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin' } });
    const data = await res.json();

    if (data.content && data.encoding === 'base64') {
      const decoded = b64decode(data.content);

      if (format === 'yaml') {
        try {
          const parsed = yaml.load(decoded);
          return json({ ...data, decoded, parsed });
        } catch {
          return json({ ...data, decoded, parsed: null, parseError: 'YAML parse failed' });
        }
      }

      if (format === 'frontmatter') {
        let frontmatter: Record<string, any> = {};
        let body = decoded;
        const match = decoded.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
        if (match) {
          try {
            frontmatter = (yaml.load(match[1]) as Record<string, any>) || {};
          } catch {
            /* ignore */
          }
          body = decoded.slice(match[0].length);
        }
        return json({ ...data, decoded, parsed: frontmatter, body });
      }

      return json({ ...data, decoded });
    }

    return json(data);
  }

  if (path === '/api/admin/create' && request.method === 'POST') {
    const body = (await request.json()) as any;
    const filePath = normalizeRepoPath(body?.path);
    if (!filePath || !isAllowedPath(filePath)) return repoPathError();
    const branch = allowedBranchOr(body?.branch, 'main');
    if (!branch) return branchError();
    if (typeof body?.content !== 'string' || body.content.length > MAX_CONTENT_CHARS) {
      return json({ error: 'Invalid or oversized content' }, 400);
    }
    const res = await fetch(`${api}/contents/${filePath}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: body?.message || 'Create via admin',
        content: b64encode(body.content),
        branch,
      }),
    });
    const data = await res.json();
    return json(data, res.status);
  }

  if (path === '/api/admin/update' && request.method === 'POST') {
    const body = (await request.json()) as any;

    // Handle format: 'yaml' — serialize data object to YAML string
    if (body?.format === 'yaml' && body?.data) {
      body.content = yaml.dump(body.data, { lineWidth: -1, noRefs: true, sortKeys: false });
      body.message = body.commitMessage || body.message || 'Update via admin';
    }

    const filePath = normalizeRepoPath(body?.path);
    if (!filePath || !isAllowedPath(filePath)) return repoPathError();
    const branch = allowedBranchOr(body?.branch, 'main');
    if (!branch) return branchError();
    if (typeof body?.content !== 'string' || body.content.length > MAX_CONTENT_CHARS) {
      return json({ error: 'Invalid or oversized content' }, 400);
    }
    if (typeof body?.sha !== 'string' || !body.sha) {
      return json({ error: 'sha is required for updates' }, 400);
    }
    const res = await fetch(`${api}/contents/${filePath}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: body?.message || 'Update via admin',
        content: b64encode(body.content),
        sha: body.sha,
        branch,
      }),
    });
    const data = await res.json();
    return json(data, res.status);
  }

  if (path === '/api/admin/delete' && request.method === 'POST') {
    const body = (await request.json()) as any;
    const filePath = normalizeRepoPath(body?.path);
    if (!filePath || !isAllowedPath(filePath)) return repoPathError();
    const branch = allowedBranchOr(body?.branch, 'main');
    if (!branch) return branchError();
    if (typeof body?.sha !== 'string' || !body.sha) {
      return json({ error: 'sha is required for deletes' }, 400);
    }
    const res = await fetch(`${api}/contents/${filePath}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: body?.message || 'Delete via admin', sha: body.sha, branch }),
    });
    return json({ success: res.ok }, res.status);
  }

  if (path === '/api/admin/publish' && request.method === 'POST') {
    // Merge draft branch into main, triggering Cloudflare Pages deployment.
    // base/head are fixed server-side; callers cannot redirect the merge.
    const res = await fetch(`${api}/merges`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'olagoon-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ base: 'main', head: 'draft', commit_message: 'Publish drafts to production' }),
    });
    if (res.status === 204) {
      return json({ success: true, message: 'Nothing to publish — draft is up to date with main' });
    }
    const data = await res.json();
    if (res.status === 409) {
      return json(
        { success: false, error: 'Merge conflict between draft and main. Resolve manually on GitHub.', conflict: data },
        409
      );
    }
    return json({ success: res.ok, ...data }, res.status);
  }

  if (path === '/api/admin/save-token' && request.method === 'POST') {
    const body = (await request.json()) as any;
    if (body?.action === 'clear') {
      const headers = new Headers({ 'Content-Type': 'application/json', ...CORS });
      headers.append('Set-Cookie', 'ks-gh-token=; Path=/; Secure; SameSite=Lax; Max-Age=0');
      return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    }
    const newToken = body?.token;
    const verified =
      typeof newToken === 'string' && (newToken.startsWith('ghp_') || newToken.startsWith('github_pat_'));
    if (!verified)
      return json({ success: false, error: 'Invalid token format. Must start with ghp_ or github_pat_' }, 400);
    const headers = new Headers({ 'Content-Type': 'application/json', ...CORS });
    headers.append(
      'Set-Cookie',
      // HttpOnly: no client-side script (and therefore no XSS) can read the
      // PAT cookie. Server-side build tooling decrypts it via
      // src/lib/token-store.ts instead of reading document.cookie.
      `ks-gh-token=${encodeURIComponent(newToken)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 24 * 60 * 60}`
    );
    return new Response(JSON.stringify({ success: true, verified: true }), { status: 200, headers });
  }

  return json({ error: 'Admin endpoint not found', path }, 404);
}

function urlParam(request: Request, key: string): string | null {
  const url = new URL(request.url);
  return url.searchParams.get(key);
}

function b64encode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b64decode(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}
