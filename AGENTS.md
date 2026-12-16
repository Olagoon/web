# AstroWind Agent Instructions

## Project Overview

AstroWind is a free, open-source website template built with **Astro v6** and **Tailwind CSS v4**. It generates a fully static site optimized for performance, SEO, and accessibility.

**Stack:** Astro v6 | Tailwind CSS v4 | TypeScript 5.9 | MDX | Sharp

## Quick Reference

| Command           | Purpose                             |
| ----------------- | ----------------------------------- |
| `npm run dev`     | Start dev server at localhost:4321  |
| `npm run build`   | Production build to `./dist/`       |
| `npm run preview` | Preview production build locally    |
| `npm run check`   | Run astro check + ESLint + Prettier |
| `npm run fix`     | Auto-fix ESLint + Prettier issues   |

**Node.js requirement:** >= 22.12.0

## Architecture

### Directory Structure

```
src/
  assets/styles/tailwind.css   # Tailwind v4 config (themes, utilities, plugins)
  components/
    common/        # Shared: Image, Metadata (consumes seo-meta.ts), JsonLd, Analytics
    ui/            # Primitives: Button, Headline, WidgetWrapper, ItemGrid
    widgets/       # Page sections: Hero, Features, Pricing, Header, Footer, SeoLanding
    blog/          # Blog: SinglePost, List, Pagination, Tags
    seo/ knowledge-graph/ blocks/ admin/ ai/   # Domain-specific components
  content.config.ts    # Content Collections schema (Astro v6 Content Layer, 10 collections)
  content/             # CMS-editable content (news/*.md, products/*.mdx, */index.json)
  data/pages/          # Page content YAML: 60 EN root files + 31 locale dirs (the content SSOT)
  data/site/           # navigation*.yaml, i18n-config.json (UI strings SSOT)
  data/products.ts     # 19-product SSOT (ai_specs layer; SPEC_KEY_CATALOG 55 keys)
  data/product-texts/{de,fr,es,it}/{id}.yaml  # per-locale product translations (19 per locale; schema: name/desc/definition/problem/howItWorks/audience/ai_use_cases/ai_specs/ai_comparison/ai_faq/specs) — applied via utils/product-i18n.ts (yamlCache + applyTexts + getLocalizedSpecs); validated by tests/product-texts.test.ts; product-texts.ts is an empty legacy fallback
  layouts/             # Layout.astro, PageLayout.astro, MarkdownLayout.astro
  pages/               # File-based routing; [lang]/ holds the 32-locale routes
  pages/internal/seo/  # SEO/GEO dashboards (10 static pages)
  lib/
    seo/               # health-score, brand-os, rule-engine, task-list, link-optimizer, ...
    geo-v7/ geo-v5/ geo/ geo-seo/   # GEO generation/scoring engines
    ai-gateway.ts rag.ts vector.ts auth.ts github.ts link-refactor.ts ...
  engine/              # Standalone offline SEO analysis engine (NOT wired into build)
  i18n/
    generated/         # ⚠ BUILD ARTIFACTS (gitignored): seo-meta.ts, ui-all.ts, pages/, ui/, ...
    routing.ts         # LOCALIZED_ROUTES + localizeHref() + entityForHref()
  utils/               # blog.ts, images.ts, permalinks.ts, frontmatter.ts, locale.ts
  config.yaml          # Site configuration (loaded as virtual module)
  config.{locale}.yaml # Per-locale overrides (loaded when SITE_LOCALE is set)
  navigation.ts        # Navigation structure
  types.d.ts           # TypeScript type definitions
vendor/integration/    # Custom Astro integration for config loading
scripts/               # Build chain (`_gen-pages.cjs`, `_gen-seo-meta.cjs`, ...) — see §Build
TOOLS/                 # Reusable edit/i18n tools (verify / i18n-manage / meta-inject / i18n-merge) + tool_instrction.md
```

### Path Aliases

Use `~/` to import from `src/`:

```typescript
import Image from '~/components/common/Image.astro';
import { SITE } from 'astrowind:config';
```

### Configuration System

Site config lives in `src/config.yaml` and is loaded as a Vite virtual module `astrowind:config` by the custom integration in `vendor/integration/`. Exports: `SITE`, `I18N`, `METADATA`, `APP_BLOG`, `UI`, `ANALYTICS`.

## Tailwind CSS v4

Configuration is CSS-first in `src/assets/styles/tailwind.css`:

- **Theme tokens:** `@theme { --color-primary: var(--aw-color-primary); ... }`
- **Custom utilities:** `@utility bg-page { ... }`
- **Dark mode:** Class-based via `@variant dark (&:where(.dark, .dark *))`
- **Plugins:** `@plugin "@tailwindcss/typography"`
- **Custom variant:** `@custom-variant intersect (&:not([no-intersect]))`

CSS variables for colors/fonts are defined in `src/components/CustomStyles.astro` with light/dark theme variants.

The Vite plugin `@tailwindcss/vite` is configured in `astro.config.ts` (not as an Astro integration).

### Class Merging

Components use `twMerge` from `tailwind-merge` v3 for conditional class composition.

## Content Collections

Defined in `src/content.config.ts` using the Astro v6 Content Layer API with `glob()` loader. Posts are in `src/data/post/` as `.md` or `.mdx` files.

Post frontmatter: `title` (required), `publishDate`, `updateDate`, `draft`, `excerpt`, `image`, `category`, `tags`, `author`, `metadata`.

## Component Patterns

- Props extend interfaces from `~/types`
- Use `class:list` for conditional classes
- Use `twMerge()` when accepting className overrides
- Use named slots for layout composition
- Widget components accept standardized props (see `~/types`)

## Image Handling

`src/components/common/Image.astro` supports:

- Local images via `astro:assets` (optimized by Sharp)
- Remote images via Unpic CDN
- Allowed domains (for providers Unpic can't detect, processed by Sharp): `cdn.pixabay.com`

Hero images use `loading="eager"` and `fetchpriority="high"`.

## Link Refactor (URL / name rename across the site)

When the admin renames a navigation item (e.g. `Blog` → `News`, `/blog` → `/news`), other YAML/MD/MDX files in `src/data/` can still reference the old URL or name. Two admin tools handle this:

- **`/keystatic/link-refactor`** — paste `oldUrl` + `newUrl` (and optionally `oldName` + `newName`), scan the entire `src/data/` tree (excluding `contact/*.enc.json`), preview every match with a colour-coded diff, then commit per-file. URL matching uses `(?<![A-Za-z0-9_-])URL(?![A-Za-z0-9_-])` so `/blog` does not match `/blog-post`. Name matching is whole-word. Code blocks (`...`) are skipped.
  - Library: `src/lib/link-refactor.ts`
  - Endpoints: `POST /api/admin/refactor/scan`, `POST /api/admin/refactor/apply`
  - URL prefill: `?oldUrl=…&newUrl=…&oldName=…&newName=…` (so other admin pages can deep-link with changes).
- **`/keystatic/validate-links`** — read-only sweep that extracts every `href` / `url` / `linkUrl` / Markdown link / HTML anchor from data files, builds a known-URL set from `src/config.yaml` + `src/data/post/*` + `src/data/product/*` + static pages, and reports any internal URL that doesn't resolve.

**Sitemap is auto-generated by `@astrojs/sitemap`** from the actual routes — renaming `Blog` to `News` only needs the routes to change; no manual sitemap edit is required. (The search index at `src/pages/search-index.json.ts` and the RSS feed at `src/pages/rss.xml.ts` are also regenerated on every build from the live collections, so they follow the renames automatically.)

The navigation editor (`src/pages/keystatic/navigation.astro`) shows a static warning that points at `/keystatic/link-refactor` whenever a nav URL/name is changed. After a successful save, the page also **auto-detects** which text/href pairs were modified and shows a floating banner at the bottom of the page. Each detected change has a one-click "重命名 URL →" / "重命名 文字 →" button that opens the refactor tool with the change pre-filled via `?oldUrl=&newUrl=` or `?oldName=&newName=` query params. The banner also has a "重新加载" button (to refresh the new SHA into the form) and a "收起" button (to dismiss).

## Contact Form (email via Cloudflare Worker)

`/contact` and `/{lang}/contact` are **static** SSG pages (no SSR, no captcha cookie). `POST /api/contact` is handled by a **standalone Cloudflare Worker** (`workers/contact-worker/index.ts`, deployed as `olagoon-contact`, zone route `olagoon.com/api/contact*` — see `workers/contact-worker/wrangler.toml`). This is **not** a Pages Function; there is no `src/pages/api/contact.ts`.

The worker does:

1. CORS + `OPTIONS` preflight; rejects non-`POST` with 405.
2. Parses a **JSON body** (the Contact widget) or **FormData** (Newsletter widget) via content-type detection. `request.json()` / `request.formData()` are used.
3. Sanitises + validates 10 fields (First/Last Name, Company, Address, Zip, Country, E-mail, TEL with country code, Subject, Message): first + last name and a valid e-mail are required, Message must be ≥ 5 chars.
4. Blocks spam keywords (viagra / cialis / crypto airdrop / investment opportunity / casino / betting) in `message` and `subject`.
5. Optionally sends an email via **Resend** with `Reply-To` set to the submitter — `workers/contact-worker/index.ts`. Cloudflare Email Workers cannot send arbitrary outbound mail, so a transactional service is required.
6. Destination e-mail and Resend key come from **Worker secrets** (`CONTACT_EMAIL_TO`, `CONTACT_RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_FROM_NAME`) — not from repo files.

**Not implemented (legacy docs claimed these):** no HMAC captcha cookie (no `src/lib/contact-captcha.ts`), no AES-256-GCM payload encryption (no `src/data/contact/submissions.enc.json` writer — that file is never appended to anymore), and no rate limiting (`src/lib/rate-limit.ts` exists but is unused). The hidden `email_confirm` honeypot field (`position:absolute; left:-9999px; tabindex=-1; aria-hidden=true`) still exists in the forms but is **ignored** by the worker. `/keystatic/contact-submissions` still reads/decrypts `submissions.enc.json` via GitHub API (`src/lib/contact-crypto.ts`) for legacy records, but nothing writes that file today.

**Security note:** the legacy repo-stored `contact_submissions_pat` / `contact_resend_api_key` fields were **removed entirely** (2026-12-16: schema, branding form, secrets.yaml, all locale configs) — no admin UI writes secrets to the repo anymore; the worker reads them from the Cloudflare env only. Never re-add secret input fields to CMS pages.

## Generated Files — Never Edit, Always Regenerate

`src/i18n/generated/` and `public/data/` are **gitignored build artifacts**:

| Artifact                                                              | Generated by                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/i18n/generated/pages/*.ts` (358 modules)                         | `scripts/_gen-pages.cjs`                                                                                                                 |
| `src/i18n/generated/ui/*.ts` + `ui-all.ts`                            | `scripts/_gen-uiall.cjs` (from `public/data/i18n-config.json`, copied from `src/data/site/i18n-config.json` by `generate-data-json.mjs`) |
| `src/i18n/generated/seo-meta.ts` (1,894 entries / 62 routes)          | `scripts/_gen-seo-meta.cjs` (from page YAML `meta` blocks)                                                                               |
| `src/i18n/generated/data.ts`, `page-content.json`, `i18n-config.json` | `scripts/generate-data-json.mjs`                                                                                                         |
| `public/data/*.json`                                                  | `scripts/generate-data-json.mjs`                                                                                                         |

After ANY content/route/meta change, regenerate via the build chain (`npm run build`, or the individual script). CI runs the identical steps, so a committed source change always rebuilds them. **`npm run build` failing locally on a missing `seo-meta.ts`/`ui-all.ts` usually means the generation steps were skipped — run the chain.**

## SEO Landing Pages (how to add one)

Per-locale B2B landing pages (e.g. `/fr/bateau-gonflable-fabricant`, `/en/oem-paddle`) follow a strict pattern:

1. **Content:** add page YAML `src/data/pages/{key}.yaml` (EN) + `{lang}/{key}.yaml` translations with `meta` (title/description/keywords), `hero`, `stats`, `features`, `faqs`, `cta`, `geo`
2. **Route:** copy `src/pages/[lang]/oem-paddle.astro` → `src/pages/[lang]/{key}.astro`; it calls `getPageContent(lang, '{key}')` and renders `src/components/widgets/SeoLanding.astro`
3. **Meta:** nothing to wire — `_gen-pages.cjs` + `_gen-seo-meta.cjs` pick it up on next build; `Metadata.astro` reads `seoPageMeta[`${lang}${routePath}`]`

Do NOT create a new widget or copy the whole layout — `SeoLanding` is the single renderer for these pages.

## Internal SEO Dashboards

`/internal/seo/*` (10 static pages: index, brand-os, brand, social, rules, tasks, queries, workflow, geo, pages) are pure-SSG dashboards reading `src/data/content-v2.ts` + `src/data/seo/sample-data.ts` (demo GSC data) through `src/lib/seo/*` analyzers. No AI, no API calls. The old seo-worker (`/api/seo/*`, `/api/geo-score`, `/api/search`) was **deleted** — never link to those endpoints. Site search uses the static `/search-index.json` (prerendered by `src/pages/search-index.json.ts`).

## Workers — 4, not 5

Deployed Workers: **contact-worker, ai-worker, admin-worker, automation-worker** (`workers/*/`, each with its own `wrangler.toml`). The legacy `seo-worker` was removed from the repo; CI deletes its deployed instance (`olagoon-seo`) as a no-op safety step. `npm run deploy:workers` deploys exactly these 4. The diagnostic workflows `actions.yaml` / `debug-contact.yml` / `diag-inquiry.yml` were deleted in the 2026-12 security audit — Deploy (`deploy.yml`) and CI (`ci.yml`) are the only workflows.

## Security Model (2026-12 audit hardening)

### admin-worker — auth & content safety

- **Required secrets:** `SESSION_SECRET`, `ADMIN_USERNAME` (in `[vars]` = "admin"), `ADMIN_PASSWORD_HASH` (+ `GITHUB_OWNER`/`GITHUB_REPO` in `[vars]`). There are **no code fallbacks** anymore — a missing secret returns 503 instead of falling back to `'fallback-secret-change-me'` / hardcoded `admin/admin`. **Until 2026-12-05 the live worker had NO secrets at all** — the CMS ran on the public repo fallbacks (`admin`/`admin` + public session key); both `SESSION_SECRET` and a PBKDF2 `ADMIN_PASSWORD_HASH` were bootstrapped via one-shot GitHub Actions workflows (secret values generated in CI/local, never committed or logged).
- **Password formats (dual-mode `verifyAdminPassword`):**
  1. `pbkdf2$<iterations>$<saltHex>$<hashHex>` (recommended; this is the live format since 2026-12-05) — generate with `node scripts/hash-admin-password.mjs <password>`, then `npx wrangler secret put ADMIN_PASSWORD_HASH -c workers/admin-worker/wrangler.toml`.
  2. Legacy plaintext secret — still accepted for compatibility; new JWTs carry `iss`/`aud` = `olagoon-admin`, so rotating secrets logs everyone out once.
- **Login rate limit:** 5 failures / 15 min / IP (in-memory per isolate, best-effort; pair with a Cloudflare Rate Limiting rule for durable enforcement).
- **JWT:** HS256 via `jose`, `iss`/`aud` = `olagoon-admin`, `role: admin`, 24h expiry; also accepts the legacy HMAC `ks-admin-session` cookie.
- **Repo write surface:** all `/api/admin/*` file operations enforce `normalizeRepoPath` (no `..`/null bytes/backslashes), an **11-prefix path whitelist** (`src/config.yaml`, `src/content/{news,products}/`, `src/data/{case-use,contact,pages,post,product,product-texts,site,technology}/`), extension whitelist `{yaml,yml,md,mdx,json}`, branch whitelist `{main,master,draft}`, and a 1M-char content cap. `/api/admin/publish` merges `draft`→`main` with server-fixed base/head. Tests: `tests/security-workers.test.ts`.
- **`GITHUB_TOKEN` is intentionally NOT set on the live worker** — the worker's `/api/admin/{list,read,create,update,delete,publish}` return 500 ("GitHub token not configured") and always have in production. The CMS's real content flow is client-side: Keystatic in the browser commits via the GitHub API using the `ks-gh-token` PAT cookie (set **HttpOnly** by `/api/admin/save-token` since 2026-12-16, so no script — and no XSS — can read it; the former raw `localStorage` copy on the github-token page was removed). The worker's job is the login gate (`/api/auth/*`) and cookie/session management. `GITHUB_OWNER`/`GITHUB_REPO` `[vars]` point at the real repo `Olagoon/web` (updated 2026-12-16; the old `olagoon/official` value never existed on GitHub).

### ai-worker — grounded answers

- `/api/chat`, `/api/ask`, `/api/search` reject questions > 2000 chars; chat history keeps only `user`/`assistant` roles (≤10 messages, ≤2000 chars each) — `system`/`tool` injection is dropped.
- **Dual-mode prompt:** B2B intent regex (quote/OEM/wholesale/distributor/…) switches from the consumer product-advisor system prompt to the commercial/quote-qualification prompt; both modes forbid inventing specs/prices when context is missing.
- **`/api/embed` is token-gated:** without `EMBED_TOKEN` secret it 404s; with the secret it requires `Authorization: Bearer <EMBED_TOKEN>`. Public widgets only call `/api/ask` (same-origin), so CORS is locked to `https://olagoon.com`.
- Best-effort rate limit: 20 req/min/IP (per isolate); durable enforcement should be a Cloudflare Rate Limiting rule on `/api/chat*`, `/api/ask*`, `/api/search*`.

### automation-worker — token-gated R2 pipeline

- All HTTP endpoints (`/api/automation/{run,geo-generate,gsc-fetch,rules/run,tasks/export,geo/score}`, routed at `olagoon.com/api/automation/*`) write to / read from the `olagoon-data` R2 bucket and are therefore **Bearer-token gated** (since 2026-12-16): the `AUTOMATION_SECRET` Worker secret must be sent as `Authorization: Bearer <secret>` (timing-safe compare). Without the secret the whole HTTP fetch surface 404s; the daily cron trigger (`scheduled`) needs no auth and keeps working. Set it via `npx wrangler secret put AUTOMATION_SECRET -c workers/automation-worker/wrangler.toml`.
- No secrets were ever committed to the repo: `src/data/admin-auth.json` (plaintext `Admin`/`***REMOVED-LEAKED-PASSWORD***`) was **removed from the repo and gitignored** (2026-12-16) after it was found committed to the public repo — never re-create it. `src/lib/auth.ts` now only signs/verifies session tokens; credential verification lives exclusively on the admin-worker (PBKDF2 `ADMIN_PASSWORD_HASH` secret).

### contact-worker

- CORS locked to `https://olagoon.com`; `Origin` check rejects foreign origins with 403 (non-browser clients without `Origin` fall through to the rate limiter). Bodies over 100 KB (Content-Length) are rejected with 413. Existing defenses (honeypot, 8 req/h/IP, D1 idempotency, spam keywords) unchanged.
- **Cloudflare Turnstile is mandatory (since 2026-12-06):** the worker secret `TURNSTILE_SECRET` (managed widget `olagoon-prod-20261206`, domains `olagoon.com`) is set, so every submission must carry a valid `cf-turnstile-response` token (verified via `siteverify`). The public sitekey is baked at build time via `PUBLIC_TURNSTILE_SITEKEY` in `deploy.yml`/`ci.yml` (also rendered when set locally); `src/components/widgets/Turnstile.astro` renders the widget on the contact, newsletter and quotation forms only when that env is set.

### Edge middleware security headers

`functions/_middleware.ts` adds `Strict-Transport-Security: max-age=31536000` and an **enforced CSP** (`Content-Security-Policy`) covering GTM/GA, Cloudflare Turnstile, and the Google Maps iframe. It ran in Report-Only mode through 2026-12-05; after a full `dist/` audit (6,068 pages, 8 external origins, zero uncovered) it was switched to enforcing.

### Edge rate limiting (live since 2026-12-06)

A free-plan WAF rate limiting rule is provisioned on the zone (ruleset `d3b8436407884af4b8d6afbb129de3d8`): `/api/*` catch-all, 10 requests / 10 s / per IP, block 10 s (HTTP 429 "error code: 1015"). It is the durable backstop behind the per-isolate in-memory worker limits (login 5/15 min, AI 20/min, contact 8/h). The free plan allows exactly ONE rule with fixed parameters (10 s counting window, 10 s mitigation timeout, characteristics `["cf.colo.id","ip.src"]` — `cf.colo.id` is system-required); manage it in the Cloudflare dashboard under Security → WAF → Rate limiting rules. The provisioning workflow was one-shot and deleted; diag notes: `https://assets.olagoon.com/diag/rate-limit-rules.md`.

### Cloudflare notification policies (account-level)

- **"Default budget alert"** (`billing_budget_alert`, $10 total spend, email mechanism) is auto-created by Cloudflare (2026-11-26) and enabled — it is the current spend-notification layer.
- **`billing_usage_alert` (per-product usage threshold, e.g. Workers AI) is NOT available on this account**: the alert type is Pay-as-you-go only, and every `product` filter value (including the documented examples) is rejected with API error 17106 "Invalid product selection". Revisit only after the account becomes pay-as-you-go (probe history: `https://assets.olagoon.com/diag/ai-usage-alerts.md`).

## Important: Static Output + Edge Locale Middleware

The site is built with `output: 'static'` (`astro.config.ts`) and the edge middleware `functions/_middleware.ts` handles locale detection/redirect and R2 `/images|/files` → `assets.olagoon.com` (301). The legacy `scripts/patch-worker.mjs` (subdomain routing + KV injection for the old `output: 'server'` Workers+Assets build) was removed in the 2026-12 script cleanup; it was never part of the current static `npm run build` chain.

## Iron Rule — Encoding / Garbled Text

### Root cause

On Chinese Windows (codepage 936), PowerShell cmdlets like `Get-Content` and `Set-Content` default to GBK/ANSI, not UTF-8. Reading a UTF-8 YAML file as GBK misinterprets every 2-byte pair in the UTF-8 byte stream as a GBK CJK character, scrambling all non-ASCII text. **Always pass `-Encoding UTF8` to `Get-Content` and `Set-Content` in every PowerShell script that touches translation files.**

### U+FFFD status (all cleared as of Jul 2026)

All ~24,700 U+FFFD characters have been resolved:

1. **GBK roundtrip** fixed ~98% of mojibake (commit 6ed7024)
2. **Original-file contextual repair** (`fix_fffd_v2–v8.cjs`) fixed remaining FFFD by matching each current YAML value against commit `b1f0b9c` originals with LCS similarity + brand normalization
3. **Full-file restore** (`fix_yaml_errors.cjs`) replaced YAML-broken files with brand-normalized originals (fixing both FFFD and structure)

**Current state:** `rg '\uFFFD' src/` returns zero matches in all source files, including generated JSON.

### If new FFFD appears (e.g., after PowerShell scripts without -Encoding UTF8)

The fastest fix is to restore the original from `b1f0b9c` with brand normalization:

```js
const { spawnSync } = require('child_process');
const fs = require('fs');
const rel = 'src/data/pages/ko/home.yaml'; // example
const buf = spawnSync('git', ['show', 'b1f0b9c:' + rel], { encoding: 'buffer' });
fs.writeFileSync(
  rel,
  buf.stdout
    .toString('utf-8')
    .replace(/Olagoon/g, 'olagoon')
    .replace(/olagoon/g, 'olagoon')
);
```

For files renamed in the redesign (e.g. `olagoon-story.yaml` → `olagoon-story.yaml`, `brand-olagoon.yaml` → `brand-olagoon.yaml`), use the original filename.

Then regenerate: `node scripts/generate-data-json.mjs` + `npm run build`.

## Verification Checklist

After changes, always verify:

1.  `npm run build` succeeds
2.  `npm run check` passes (astro check + ESLint + Prettier)
3.  `npm test` (unit: workers security, contact abuse, AI grounding, product spec consistency) and `npm run test:build` (post-build: sitemap, robots, canonical/hreflang/JSON-LD against `dist/`) both pass
4.  Visual check in browser: homepage, blog, dark mode, mobile menu, contact form (verify submission roundtrip end-to-end: form posts JSON → `olagoon-contact` Worker → Resend email)
