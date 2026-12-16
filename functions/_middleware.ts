const LANGUAGES: Record<string, string> = {
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  pt: 'Português',
  ar: 'العربية',
  it: 'Italiano',
  ru: 'Русский',
  pl: 'Polski',
  nl: 'Nederlands',
  sv: 'Svenska',
  no: 'Norsk',
  el: 'Ελληνικά',
  tr: 'Türkçe',
  fi: 'Suomi',
  cs: 'Čeština',
  da: 'Dansk',
  ro: 'Română',
  th: 'ไทย',
  hr: 'Hrvatski',
  hu: 'Magyar',
  sk: 'Slovenčina',
  bg: 'Български',
  sl: 'Slovenščina',
  sr: 'Српски',
  id: 'Bahasa Indonesia',
  he: 'עברית',
  ms: 'Bahasa Melayu',
  lt: 'Lietuvių',
  lv: 'Latviešu',
  et: 'Eesti',
  tl: 'Tagalog',
};

const DEFAULT_LANG = 'en';

const LOCALE_MAP: Record<string, string> = {
  FR: 'fr',
  DE: 'de',
  ES: 'es',
  PT: 'pt',
  BR: 'pt',
  IT: 'it',
  PL: 'pl',
  RU: 'ru',
  SA: 'ar',
  AE: 'ar',
  EG: 'ar',
  NL: 'nl',
  SE: 'sv',
  NO: 'no',
  GR: 'el',
  TR: 'tr',
  FI: 'fi',
  CZ: 'cs',
  DK: 'da',
  RO: 'ro',
  TH: 'th',
  HR: 'hr',
  HU: 'hu',
  SK: 'sk',
  BG: 'bg',
  SI: 'sl',
  RS: 'sr',
  ID: 'id',
  IL: 'he',
  MY: 'ms',
  LT: 'lt',
  LV: 'lv',
  EE: 'et',
  PH: 'tl',
};

const ACCEPT_LANG_MAP: Record<string, string> = {
  fr: 'fr',
  de: 'de',
  es: 'es',
  pt: 'pt',
  it: 'it',
  pl: 'pl',
  ru: 'ru',
  ar: 'ar',
  nl: 'nl',
  sv: 'sv',
  no: 'no',
  el: 'el',
  tr: 'tr',
  fi: 'fi',
  cs: 'cs',
  da: 'da',
  ro: 'ro',
  th: 'th',
  hr: 'hr',
  hu: 'hu',
  sk: 'sk',
  bg: 'bg',
  sl: 'sl',
  sr: 'sr',
  id: 'id',
  he: 'he',
  ms: 'ms',
  lt: 'lt',
  lv: 'lv',
  et: 'et',
  tl: 'tl',
};

const ASSETS_BASE = 'https://assets.olagoon.com';
const I18N_EXCLUDED = [
  '/api',
  '/keystatic',
  '/admin',
  '/login',
  '/internal',
  '/images',
  '/assets',
  '/favicon',
  '/llms',
  // root-only pages with no /en/ equivalent: without exclusion the EN rewrite
  // below turns them into live 404s (dist root asset exists but is never served)
  '/ai-context',
  '/thank-you',
  '/about/olagoon-brand',
  '/bundles',
  '/resources/download-catalog',
  '/research/fusion-lamination-vs-glue',
  '/research/pvc-material-specs',
  '/research/quality-testing-standards',
  '/research/uv-printing-vs-eva-block',
];
const ASSET_PREFIXES = ['/images', '/files'];

// True 301s for legacy/alias URLs. These used to be prerendered
// Astro.redirect stub pages, but a static build turns Astro.redirect into a
// 200 + <meta http-equiv="refresh"> page (never an HTTP redirect), and
// Cloudflare Pages _redirects rules do NOT apply to requests handled by
// Functions — so legacy redirects must live here, above the i18n logic.
// Keys are locale-stripped path suffixes (no trailing slash). A
// language-prefixed request keeps its prefix; a root request gets a root
// target which the i18n logic below then localizes.
const LEGACY_REDIRECTS: Record<string, string> = {
  '/about/olagoon': '/about/',
  '/olagoon': '/about/',
  '/brand': '/olagoon-story/',
  '/brand/olagoon': '/olagoon-story/',
  '/brand-story': '/olagoon-story/',
  '/oem-process': '/oem-odm-manufacturer/',
  '/oem-odm': '/oem-odm-manufacturer/',
  '/quality-testing': '/quality/',
  '/use-cases/fishing-from-inflatable-craft': '/products/',
  '/use-cases/touring-distance-paddling': '/use-cases/',
  '/solutions/diving-center-boats': '/solutions/rental-operators/',
  '/solutions/fishing-boat-solutions': '/solutions/',
  '/solutions/marine-tourism-equipment': '/solutions/resorts-hotels/',
  '/solutions/oem-brands': '/solutions/build-your-own-brand/',
  '/solutions/rescue-watercraft': '/solutions/distributors/',
  '/solutions/yacht-tender-solutions': '/solutions/build-your-own-brand/',
  // Pre-SUP-refactor hyphenated aliases (pages removed in 540908c1): same 301
  // treatment so old backlinks land on the closest live topic instead of 404.
  '/solutions-diving-center-boats': '/solutions/rental-operators/',
  '/solutions-fishing-boat-solutions': '/solutions/',
  '/solutions-marine-tourism-equipment': '/solutions/resorts-hotels/',
  '/solutions-rescue-watercraft': '/solutions/distributors/',
  '/solutions-yacht-tender-solutions': '/solutions/build-your-own-brand/',
  // Pre-pool-refactor SUP landing pages (removed in the OLagoon pool rebrand):
  // 301 them to the closest live pool page so old backlinks keep resolving.
  '/inflatable-sup': '/pools/',
  '/adventure-sup': '/pools/',
  '/all-around-sup': '/pools/',
  '/beginner-sup': '/pools/',
  '/fishing-sup': '/pools/',
  '/giant-sup': '/pools/',
  '/kids-sup': '/pools/',
  '/lightweight-sup': '/pools/',
  '/performance-sup': '/pools/',
  '/surf-sup': '/pools/',
  '/touring-sup': '/pools/',
  '/travel-sup': '/pools/',
  '/ultra-stable-sup': '/pools/',
  '/whitewater-sup': '/pools/',
  '/yoga-sup': '/pools/',
  '/sup-accessories': '/accessory/',
  '/private-label-sup': '/oem-odm-manufacturer/',
  '/sup-manufacturer': '/oem-odm-manufacturer/',
  '/odm-sup-board': '/oem-odm-manufacturer/',
  '/oem-sup-board': '/oem-odm-manufacturer/',
  '/guides/kayak-techniques': '/guides/',
  '/research/board-hull-design': '/research/drop-stitch-technology/',
  '/research/eva-foam-technology': '/research/uv-printing-vs-eva-block/',
  '/research/fin-systems-guide': '/research/drop-stitch-technology/',
  '/research/sup-manufacturing-process': '/research/oem-buyer-guide/',
  '/research/sup-paddle-technology': '/research/drop-stitch-technology/',
  '/research/sup-valve-types': '/research/drop-stitch-technology/',
  // Deleted marine-industry SUP-guide series (removed in the OLagoon pool rebrand):
  // root + 32 locale pages + llms data route all 301 to the pool guides hub.
  '/marine-industry': '/guides/',
  '/llms/marine-industry/inflatable-boat-guide': '/guides/',
  // Retired SUP-era guide slugs (search index + old backlinks): 301 to the
  // closest live pool guide so old links keep resolving.
  '/guides/beginner-guide': '/guides/pool-setup-guide/',
  '/guides/choosing-paddle': '/guides/',
  '/guides/how-to-choose-your-sup': '/guides/choosing-a-drop-stitch-pool/',
  '/guides/inflatable-vs-hard': '/guides/inflatable-pool-vs-rigid-pool/',
  '/guides/sup-techniques': '/guides/',
  '/guides/multi-day-trip': '/guides/',
  '/guides/paddling-techniques': '/guides/',
  '/guides/sup-fishing': '/guides/',
  '/guides/sup-fitness': '/guides/',
  '/guides/sup-maintenance': '/guides/pool-winter-storage/',
  '/guides/sup-with-kids': '/guides/pool-safety-essentials/',
  '/guides/sup-yoga': '/guides/',
  '/guides/understanding-specs': '/guides/choosing-a-drop-stitch-pool/',
  '/guides/weather-conditions': '/guides/pool-safety-essentials/',
};

function getLegacyRedirectTarget(pathname: string): string | null {
  const p = pathname.replace(/\/+$/, '');
  const langMatch = p.match(/^\/([a-z]{2})(\/.+)$/);
  if (langMatch && langMatch[1] in LANGUAGES) {
    const target = LEGACY_REDIRECTS[langMatch[2]];
    return target ? `/${langMatch[1]}${target}` : null;
  }
  return LEGACY_REDIRECTS[p] || null;
}

function hasExtension(url: string): boolean {
  return /\.[a-z0-9]+(\?.*)?$/i.test(url);
}

function shouldSkipI18n(url: string): boolean {
  if (hasExtension(url)) return true;
  return I18N_EXCLUDED.some((p) => url === p || url.startsWith(p + '/'));
}

function shouldRedirectToR2(url: string): boolean {
  return ASSET_PREFIXES.some((p) => url === p || url.startsWith(p + '/'));
}

function detectLocale(request: Request): string {
  const cookie = request.headers.get('cookie') || '';
  const cookieMatch = cookie.match(/(?:^|;\s*)x-user-locale=([a-z]{2})(?:;|$)/);
  if (cookieMatch && LANGUAGES[cookieMatch[1]]) return cookieMatch[1];

  const country = request.headers.get('cf-ipcountry');
  if (country && LOCALE_MAP[country]) return LOCALE_MAP[country];

  const acceptLang = request.headers.get('accept-language');
  if (acceptLang) {
    const tags = acceptLang.split(',').map((t) => {
      const parts = t.trim().split(';q=');
      return { lang: parts[0].split('-')[0], q: parseFloat(parts[1]) || 1 };
    });
    tags.sort((a, b) => b.q - a.q);
    for (const t of tags) {
      if (ACCEPT_LANG_MAP[t.lang]) return ACCEPT_LANG_MAP[t.lang];
    }
  }

  return DEFAULT_LANG;
}

// Content-Security-Policy (enforcing since 2026-12-05; previously shipped in
// Report-Only mode while coverage was verified against real traffic — a dist
// audit found every externally-loaded origin is allowlisted). Sources reflect
// what the site actually loads: self + R2 assets, Unpic/pixabay remote images,
// Google Fonts none (fonts are bundled), GTM/GA analytics, Cloudflare Turnstile
// on contact forms, and the Google Maps iframe on pages that render the Map
// widget. Cross-origin iframe internals are governed by the iframe's own policy,
// so frame-src only needs the iframe origins themselves.
const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://assets.olagoon.com https://cdn.pixabay.com https://www.google-analytics.com https://www.googletagmanager.com",
  "font-src 'self' data:",
  "connect-src 'self' https://assets.olagoon.com https://www.google-analytics.com https://www.googletagmanager.com https://challenges.cloudflare.com",
  "frame-src 'self' https://challenges.cloudflare.com https://www.google.com",
  "media-src 'self' https://assets.olagoon.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

function setSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('Content-Security-Policy', CSP_POLICY);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest: (...args: any[]) => any = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (shouldRedirectToR2(pathname)) {
    return setSecurityHeaders(Response.redirect(ASSETS_BASE + pathname, 301));
  }

  const legacyTarget = getLegacyRedirectTarget(pathname);
  if (legacyTarget) {
    return setSecurityHeaders(Response.redirect(url.origin + legacyTarget + url.search, 301));
  }

  if (shouldSkipI18n(pathname)) {
    return setSecurityHeaders(await next());
  }

  const pathLang = pathname.split('/')[1]?.split('?')[0] || '';
  const hasLangPrefix = pathLang in LANGUAGES;

  if (hasLangPrefix && pathLang === DEFAULT_LANG) {
    if (pathname === `/${DEFAULT_LANG}` || pathname === `/${DEFAULT_LANG}/`) {
      return setSecurityHeaders(Response.redirect(url.origin + '/' + url.search, 308));
    }
  }

  if (!hasLangPrefix) {
    const detected = detectLocale(request);
    if (detected !== DEFAULT_LANG) {
      const dest = pathname === '/' || pathname === '' ? `/${detected}/` : `/${detected}${pathname}`;
      return setSecurityHeaders(Response.redirect(url.origin + dest + url.search, 302));
    }
    // Rewrite to default language prefix so static files at /en/... are served
    const rewriteDest = pathname === '/' || pathname === '' ? `/${DEFAULT_LANG}/` : `/${DEFAULT_LANG}${pathname}`;
    const rewriteUrl = new URL(rewriteDest, url.origin);
    return setSecurityHeaders(await next(rewriteUrl.toString()));
  }

  return setSecurityHeaders(await next());
};
