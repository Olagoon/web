import { describe, expect, it } from 'vitest';
import { products } from '~/data/products';

// Frozen catalog of every ai_specs key in the 19 product records (baseline
// 2026-12-05). A NEW key fails the test below on purpose: adding one means the
// spec vocabulary is drifting again — add it here consciously (and ideally
// consolidate it with an existing key instead, see SPEC_KEY_FAMILIES).
const KNOWN_SPEC_KEYS = new Set([
  'length',
  'width',
  'height',
  'wall_thickness',
  'max_pressure',
  'weight',
  'capacity',
  'warranty',
  'flow_rate',
  'filter_media',
  'valve',
  'power',
  'material',
  'fit',
  'uv_rating',
  'features',
  'puncture_rating',
  'sizes',
  'load_rating',
  'shape',
  'recommended_pressure',
  'operating_water_temp',
  'setup',
  'walls',
  'water_ports',
  'use_modes',
  'portability',
  'floor',
  'seats',
  'design',
  'circulation',
  'inner_span',
  'base_width',
  'tubing',
  'steps',
  'feet',
  'finish',
  'packing',
  'models',
  'connectors',
  'included',
  'compatible_with',
  'pressure_range',
  'battery',
  'power_source',
  'model',
  'voltage',
  'function',
  'product_size',
  'certifications',
  'cover',
  'storage_bag',
  'use',
  'patches',
  'adhesive',
  'tools',
]);

// Keys that describe the SAME physical concept. A single product must not carry
// two of them at once — the AI could quote contradictory pressures. When the
// data is migrated to a typed model these families collapse into one field.
const SPEC_KEY_FAMILIES: Record<string, string[]> = {
  pressure: ['max_pressure', 'recommended_pressure', 'pressure_range', 'working_pressure', 'operating_pressure'],
};

// Known baseline exceptions: products that currently carry more than one key
// from the same family. Fixing a listed product makes this list stale and the
// "stale exceptions" test fail until the id is removed here.
const FAMILY_CONFLICT_EXCEPTIONS: Record<string, string[]> = {
  pressure: ['round-pool'],
};

describe('product data: structure', () => {
  it('has unique product ids', () => {
    const ids = products.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every POOL product carries ai_specs', () => {
    for (const p of products) {
      if (p.category === 'POOL') {
        expect(Object.keys(p.ai_specs).length, `${p.id} has empty ai_specs`).toBeGreaterThan(0);
      }
    }
  });
});

describe('product data: spec key consistency', () => {
  const offenders: string[] = [];
  for (const p of products) {
    for (const key of Object.keys(p.ai_specs)) {
      if (!KNOWN_SPEC_KEYS.has(key)) offenders.push(`${p.id}: ${key}`);
    }
  }

  it('uses only known spec keys (extend KNOWN_SPEC_KEYS consciously)', () => {
    expect(offenders).toEqual([]);
  });

  it('reports spec-key alias usage for migration planning', () => {
    const aliasCounts: Record<string, number> = {};
    for (const p of products) {
      for (const familyKeys of Object.values(SPEC_KEY_FAMILIES)) {
        for (const key of familyKeys) {
          if (key in p.ai_specs) aliasCounts[key] = (aliasCounts[key] || 0) + 1;
        }
      }
    }

    console.log('pressure-family alias usage:', JSON.stringify(aliasCounts));
    expect(Object.keys(aliasCounts).length).toBeGreaterThan(0);
  });

  for (const [family, familyKeys] of Object.entries(SPEC_KEY_FAMILIES)) {
    it(`at most one ${family} key per product (except known exceptions)`, () => {
      const exceptions = new Set(FAMILY_CONFLICT_EXCEPTIONS[family] || []);
      const conflicts: string[] = [];
      for (const p of products) {
        const present = familyKeys.filter((key) => key in p.ai_specs);
        if (present.length > 1 && !exceptions.has(p.id)) {
          conflicts.push(`${p.id}: ${present.join(' + ')}`);
        }
      }
      expect(conflicts).toEqual([]);
    });

    it(`${family} exception list is not stale`, () => {
      const exceptions = FAMILY_CONFLICT_EXCEPTIONS[family] || [];
      for (const id of exceptions) {
        const p = products.find((candidate) => candidate.id === id);
        expect(p, `exception ${id} no longer exists`).toBeDefined();
        const present = familyKeys.filter((key) => key in (p?.ai_specs || {}));
        expect(present.length, `${id} was fixed — remove it from ${family} exceptions`).toBeGreaterThan(1);
      }
    });
  }
});
