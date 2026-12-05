import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads the committed i18n SSOT so the sitemap/hreflang expectations follow the
// configured locale set instead of a hand-maintained copy.
const LOCALES: string[] = Object.keys(JSON.parse(readFileSync('src/data/site/i18n-config.json', 'utf8')));

function parseUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
}

describe('build output: sitemap', () => {
  const sitemapIndex = readFileSync('dist/sitemap-index.xml', 'utf8');
  const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
  const urls = parseUrls(sitemap);

  it('index references the production sitemap', () => {
    expect(sitemapIndex).toContain('<loc>https://olagoon.com/sitemap-0.xml</loc>');
  });

  it('contains thousands of production URLs', () => {
    expect(urls.length).toBeGreaterThan(4000);
  });

  it('uses only absolute production URLs', () => {
    for (const url of urls) {
      expect(url.startsWith('https://olagoon.com/'), `non-production URL: ${url}`).toBe(true);
    }
  });

  it('contains no duplicate URLs', () => {
    expect(new Set(urls).size, 'sitemap has duplicate <loc> entries').toBe(urls.length);
  });

  it('two-letter path prefixes are always configured locales', () => {
    const localeSet = new Set(LOCALES);
    const unknown: string[] = [];
    for (const url of urls) {
      const match = url.match(/^https:\/\/olagoon\.com\/([a-z]{2})(?:\/|$)/);
      if (match && !localeSet.has(match[1])) unknown.push(`${match[1]} — ${url}`);
    }
    expect(unknown).toEqual([]);
  });

  it('covers the locale homepages of every configured locale (en at root)', () => {
    const urlSet = new Set(urls);
    const missing = LOCALES.filter(
      (locale) => !urlSet.has(locale === 'en' ? 'https://olagoon.com/' : `https://olagoon.com/${locale}/`)
    );
    expect(missing).toEqual([]);
  });
});

describe('build output: robots.txt', () => {
  const robots = readFileSync('dist/robots.txt', 'utf8');

  it('points crawlers at the sitemap index', () => {
    expect(robots).toContain('Sitemap: https://olagoon.com/sitemap-index.xml');
  });

  it('keeps private surfaces disallowed', () => {
    for (const path of ['/keystatic/', '/admin/', '/internal/', '/api/']) {
      expect(robots).toContain(`Disallow: ${path}`);
    }
  });
});
