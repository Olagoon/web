import fs from 'fs';
import yaml from 'js-yaml';
import { products, type ProductRecord } from '~/data/products';
import { productTexts } from '~/data/product-texts';

export interface LocalizedSpecRow {
  label: string;
  value: string;
}

// YAML schema for src/data/product-texts/{locale}/{id}.yaml:
// any subset of the ProductRecord text fields (incl. ai_specs) plus a
// `specs` array of visible spec rows ({ label, value } pairs).
export interface ProductTextsYaml extends Partial<ProductRecord> {
  specs?: LocalizedSpecRow[];
}

// Build-time cache: each YAML file is parsed once per locale/product pair
// instead of once per localizeProduct() call (a single product page hits the
// same product ~8x via related products, compare links, and JSON-LD).
const yamlCache = new Map<string, ProductTextsYaml | null>();

function loadProductYaml(locale: string, productId: string): ProductTextsYaml | null {
  const cacheKey = `${locale}/${productId}`;
  if (yamlCache.has(cacheKey)) {
    return yamlCache.get(cacheKey) ?? null;
  }
  let loaded: ProductTextsYaml | null = null;
  try {
    const yamlPath = `src/data/product-texts/${locale}/${productId}.yaml`;
    if (fs.existsSync(yamlPath)) {
      const raw = fs.readFileSync(yamlPath, 'utf8');
      const texts = yaml.load(raw) as ProductTextsYaml | null;
      if (texts && typeof texts === 'object') {
        loaded = texts;
      }
    }
  } catch {
    loaded = null;
  }
  yamlCache.set(cacheKey, loaded);
  return loaded;
}

function applyTexts(product: ProductRecord, texts: Partial<ProductRecord>): ProductRecord {
  return {
    ...product,
    name: texts.name ?? product.name,
    desc: texts.desc ?? product.desc,
    definition: texts.definition ?? product.definition,
    problem: texts.problem ?? product.problem,
    howItWorks: texts.howItWorks ?? product.howItWorks,
    audience: texts.audience ?? product.audience,
    ai_use_cases: texts.ai_use_cases ?? product.ai_use_cases,
    ai_specs: texts.ai_specs ?? product.ai_specs,
    ai_comparison: texts.ai_comparison ?? product.ai_comparison,
    ai_faq: texts.ai_faq ?? product.ai_faq,
  };
}

export function localizeProduct(product: ProductRecord, locale: string): ProductRecord {
  if (locale === 'en') return product;

  const yamlTexts = loadProductYaml(locale, product.id);
  if (yamlTexts) {
    return applyTexts(product, yamlTexts);
  }

  const texts = productTexts[locale]?.[product.id];
  if (!texts) return product;
  return applyTexts(product, texts);
}

// Visible spec rows (label/value) ship in the same YAML under `specs`.
// Falls back to the EN rows from the content collection when the locale has
// no YAML file or the YAML omits the `specs` array.
export function getLocalizedSpecs(locale: string, productId: string, fallback: LocalizedSpecRow[]): LocalizedSpecRow[] {
  if (locale === 'en') return fallback;
  const yamlTexts = loadProductYaml(locale, productId);
  const specs = yamlTexts?.specs;
  return Array.isArray(specs) && specs.length > 0 ? specs : fallback;
}

export function getLocalizedProducts(locale: string): ProductRecord[] {
  return products.map((p) => localizeProduct(p, locale));
}
