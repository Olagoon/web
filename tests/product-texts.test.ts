import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { products, SPEC_KEY_CATALOG } from '~/data/products';

// Validates every translation YAML under src/data/product-texts/{locale}/.
// Locale dirs are discovered dynamically, so later translation batches are
// covered automatically. The schema mirrors src/utils/product-i18n.ts:
// the ProductRecord text fields plus a visible `specs` row array.

interface SpecRow {
  label?: unknown;
  value?: unknown;
}

interface FaqItem {
  q?: unknown;
  a?: unknown;
}

interface ProductTextFile {
  name?: unknown;
  desc?: unknown;
  definition?: unknown;
  problem?: unknown;
  howItWorks?: unknown;
  audience?: unknown;
  ai_use_cases?: unknown;
  ai_specs?: unknown;
  ai_comparison?: unknown;
  ai_faq?: unknown;
  specs?: unknown;
}

const KNOWN_SPEC_KEYS = new Set<string>(SPEC_KEY_CATALOG);
const TEXTS_ROOT = path.resolve(process.cwd(), 'src/data/product-texts');
const EN_BY_ID = new Map(products.map((p) => [p.id, p]));

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function discoverLocales(): string[] {
  if (!fs.existsSync(TEXTS_ROOT)) return [];
  return fs
    .readdirSync(TEXTS_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function loadYaml(locale: string, id: string): ProductTextFile {
  const raw = fs.readFileSync(path.join(TEXTS_ROOT, locale, `${id}.yaml`), 'utf8');
  return (yaml.load(raw) ?? {}) as ProductTextFile;
}

describe('product-texts translations', () => {
  const locales = discoverLocales();

  it('has at least one locale batch (de/fr/es/it ship first)', () => {
    expect(locales.length).toBeGreaterThan(0);
  });

  for (const locale of locales) {
    describe(`locale: ${locale}`, () => {
      const dir = path.join(TEXTS_ROOT, locale);
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.yaml'))
        .sort();

      it('covers exactly the 19 product ids', () => {
        const ids = files.map((f) => f.replace(/\.yaml$/, ''));
        expect(ids).toEqual(products.map((p) => p.id).sort());
      });

      for (const file of files) {
        const id = file.replace(/\.yaml$/, '');
        const en = EN_BY_ID.get(id);

        describe(`${locale}/${file}`, () => {
          it('maps to a known product id', () => {
            expect(en, `unknown product id ${id}`).toBeDefined();
          });

          if (!en) return;

          const data = loadYaml(locale, id);

          it('keeps the product name in English (brand names are not translated)', () => {
            expect(data.name).toBe(en.name);
          });

          it('has all required text sections', () => {
            for (const key of [
              'name',
              'desc',
              'definition',
              'problem',
              'howItWorks',
              'audience',
              'ai_comparison',
            ] as const) {
              expect(isNonEmptyString(data[key]), `${key} missing/empty`).toBe(true);
            }
          });

          it('has a non-empty ai_use_cases string array', () => {
            expect(Array.isArray(data.ai_use_cases)).toBe(true);
            const arr = data.ai_use_cases as unknown[];
            expect(arr.length).toBeGreaterThan(0);
            for (const uc of arr) {
              expect(isNonEmptyString(uc), `use case not a non-empty string: ${String(uc)}`).toBe(true);
            }
          });

          it('has ai_specs with only catalog keys and a warranty', () => {
            expect(data.ai_specs && typeof data.ai_specs === 'object').toBe(true);
            const specs = data.ai_specs as Record<string, unknown>;
            expect(Object.keys(specs).length).toBeGreaterThan(0);
            for (const key of Object.keys(specs)) {
              expect(KNOWN_SPEC_KEYS.has(key), `unknown ai_specs key: ${key}`).toBe(true);
              expect(isNonEmptyString(specs[key]), `empty value for ai_specs key: ${key}`).toBe(true);
            }
            expect(KNOWN_SPEC_KEYS.has('warranty') && isNonEmptyString(specs['warranty'])).toBe(true);
          });

          it('has an ai_faq array with non-empty q/a pairs', () => {
            expect(Array.isArray(data.ai_faq)).toBe(true);
            const faq = data.ai_faq as FaqItem[];
            expect(faq.length).toBeGreaterThan(0);
            for (const item of faq) {
              expect(isNonEmptyString(item.q)).toBe(true);
              expect(isNonEmptyString(item.a)).toBe(true);
            }
          });

          it('has a visible specs array with non-empty label/value rows', () => {
            expect(Array.isArray(data.specs)).toBe(true);
            const rows = data.specs as SpecRow[];
            expect(rows.length).toBeGreaterThan(0);
            for (const row of rows) {
              expect(isNonEmptyString(row.label), `bad spec row label in ${id}`).toBe(true);
              expect(isNonEmptyString(row.value), `bad spec row value for label ${String(row.label)}`).toBe(true);
            }
          });
        });
      }
    });
  }
});
