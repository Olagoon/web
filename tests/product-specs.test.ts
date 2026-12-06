import { describe, expect, it } from 'vitest';
import { products, SPEC_KEY_CATALOG, validateProductRecords } from '~/data/products';

// Single source of truth: the frozen key catalog now lives in
// src/data/products.ts (SPEC_KEY_CATALOG) and ai_specs is typed as
// Partial<Record<ProductSpecKey, string>> — a typo'd or new key fails at
// compile time, and the runtime test below double-checks the data against the
// same catalog. Extend the catalog consciously (ideally consolidate with an
// existing key instead, see SPEC_KEY_FAMILIES).
const KNOWN_SPEC_KEYS = new Set<string>(SPEC_KEY_CATALOG);

// Keys that describe the SAME physical concept. A single product must not carry
// two of them at once — the AI could quote contradictory pressures. When the
// data is migrated to a typed model these families collapse into one field.
const SPEC_KEY_FAMILIES: Record<string, string[]> = {
  pressure: ['max_pressure', 'pressure_range', 'working_pressure', 'operating_pressure'],
};

// Known baseline exceptions: products that currently carry more than one key
// from the same family. The pressure family has had zero exceptions since the
// 2026-12-06 unification (round-pool migrated to max_pressure only) — keep
// this empty unless the owner explicitly signs off on a new conflict.
const FAMILY_CONFLICT_EXCEPTIONS: Record<string, string[]> = {
  pressure: [],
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

  it('satisfies validateProductRecords (warranty, dimension coherence)', () => {
    expect(validateProductRecords(products)).toEqual([]);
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
