import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LOCALES: string[] = Object.keys(JSON.parse(readFileSync('src/data/site/i18n-config.json', 'utf8')));
const SITE = 'https://olagoon.com';

interface HeadLinks {
  canonical: string;
  hreflang: Array<{ lang: string; href: string }>;
  jsonLd: unknown[];
}

function parseHead(file: string): HeadLinks {
  const html = readFileSync(file, 'utf8');
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || '';
  const hreflang = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => ({
    lang: m[1],
    href: m[2],
  }));
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => {
      try {
        return JSON.parse(m[1]);
      } catch {
        return null;
      }
    })
    .filter((v) => v !== null);
  return { canonical, hreflang, jsonLd };
}

function expectCanonicalPage(relPath: string, expectedCanonical: string): void {
  const { canonical, hreflang, jsonLd } = parseHead(`dist/${relPath}`);
  expect(canonical, `canonical of ${relPath}`).toBe(expectedCanonical);
  expect(canonical.startsWith(`${SITE}/`)).toBe(true);

  const langs = new Set(hreflang.map((h) => h.lang));
  const missing = LOCALES.filter((locale) => !langs.has(locale));
  expect(missing, `${relPath} misses hreflang entries`).toEqual([]);
  for (const { lang, href } of hreflang) {
    expect(href.startsWith(`${SITE}/`), `hreflang ${lang} of ${relPath} is not absolute`).toBe(true);
    if (lang !== 'x-default' && LOCALES.includes(lang)) {
      // A localized alternate must live under its own locale prefix (en at root).
      const expectedPrefix = lang === 'en' ? `${SITE}/` : `${SITE}/${lang}/`;
      expect(href.startsWith(expectedPrefix), `hreflang ${lang} of ${relPath} points at ${href}`).toBe(true);
    }
  }

  expect(jsonLd.length, `${relPath} has no valid JSON-LD`).toBeGreaterThan(0);
}

describe('build output: SEO head tags', () => {
  it('locale homepages are self-canonical with a complete hreflang set and JSON-LD', () => {
    expectCanonicalPage('index.html', `${SITE}/`);
    for (const locale of LOCALES.filter((l) => l !== 'en')) {
      expectCanonicalPage(`${locale}/index.html`, `${SITE}/${locale}/`);
    }
  });

  it('product pages are self-canonical with locale-prefixed alternates', () => {
    expectCanonicalPage('en/products/compact-plunge/index.html', `${SITE}/en/products/compact-plunge/`);
    expectCanonicalPage('fr/index.html', `${SITE}/fr/`);
  });

  it('home page JSON-LD declares a recognized schema graph', () => {
    const { jsonLd } = parseHead('dist/index.html');
    const types: string[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (node && typeof node === 'object') {
        const record = node as Record<string, unknown>;
        if (typeof record['@type'] === 'string') types.push(record['@type']);
        if (Array.isArray(record['@graph'])) walk(record['@graph']);
      }
    };
    walk(jsonLd);
    expect(types.length).toBeGreaterThan(0);
    expect(types).toEqual(expect.arrayContaining(['Organization']));
  });
});
