import { describe, expect, it, vi } from 'vitest';
import {
  RESPONSIVE_WIDTHS,
  responsiveImageSize,
  responsiveImageSrc,
  responsiveImageSrcset,
} from '~/lib/responsive-assets';

vi.mock('~/data/generated/responsive-variants', () => ({
  default: {
    '/images/olagoon/products/board.webp': {
      width: 1600,
      height: 900,
      variants: [
        { width: 480, path: '/images/olagoon/products/board-480w.webp' },
        { width: 768, path: '/images/olagoon/products/board-768w.webp' },
        { width: 1200, path: '/images/olagoon/products/board-1200w.webp' },
        { width: 1920, path: '/images/olagoon/products/board-1920w.webp' },
      ],
    },
    '/images/hero.jpg': {
      width: 2400,
      height: 1350,
      variants: [{ width: 1200, path: '/images/hero-1200w.webp' }],
    },
  },
}));

describe('responsive asset URLs', () => {
  const source = 'https://assets.olagoon.com/images/olagoon/products/board.webp';

  it('creates a width-specific WebP URL when that width exists in the manifest', () => {
    expect(responsiveImageSrc(source, 768)).toBe('https://assets.olagoon.com/images/olagoon/products/board-768w.webp');
  });

  it('keeps the original URL when no variant matches the requested width', () => {
    expect(responsiveImageSrc(source, 999)).toBe(source);
    expect(responsiveImageSrc(source)).toBe(source);
  });

  it('creates a srcset for the requested widths', () => {
    expect(responsiveImageSrcset(source, [480, 1200])).toBe(
      'https://assets.olagoon.com/images/olagoon/products/board-480w.webp 480w, ' +
        'https://assets.olagoon.com/images/olagoon/products/board-1200w.webp 1200w'
    );
  });

  it('returns undefined when none of the requested widths exist', () => {
    expect(responsiveImageSrcset(source, [300])).toBeUndefined();
  });

  it('creates a full srcset when no widths are requested', () => {
    expect(responsiveImageSrcset('/images/olagoon/products/board.webp')).toBe(
      '/images/olagoon/products/board-480w.webp 480w, ' +
        '/images/olagoon/products/board-768w.webp 768w, ' +
        '/images/olagoon/products/board-1200w.webp 1200w, ' +
        '/images/olagoon/products/board-1920w.webp 1920w'
    );
  });

  it('emits URLs in the same relative or absolute form as the input', () => {
    expect(responsiveImageSrcset('/images/hero.jpg', [1200])).toBe('/images/hero-1200w.webp 1200w');
    expect(responsiveImageSrcset('https://assets.olagoon.com/images/hero.jpg', [1200])).toBe(
      'https://assets.olagoon.com/images/hero-1200w.webp 1200w'
    );
  });

  it('does not transform non-R2 URLs', () => {
    expect(responsiveImageSrc('https://images.example.com/board.webp', 768)).toBe(
      'https://images.example.com/board.webp'
    );
    expect(responsiveImageSrcset('https://images.example.com/board.webp')).toBeUndefined();
  });

  it('returns undefined srcset for R2 images missing from the manifest', () => {
    expect(responsiveImageSrcset('https://assets.olagoon.com/images/missing.webp')).toBeUndefined();
    expect(responsiveImageSrc('https://assets.olagoon.com/images/missing.webp', 768)).toBe(
      'https://assets.olagoon.com/images/missing.webp'
    );
  });

  it('exposes intrinsic dimensions from the manifest', () => {
    expect(responsiveImageSize(source)).toEqual({ width: 1600, height: 900 });
    expect(responsiveImageSize('https://assets.olagoon.com/images/missing.webp')).toEqual({});
  });

  it('exposes the shared width ladder', () => {
    expect(RESPONSIVE_WIDTHS).toEqual([480, 768, 1200, 1920]);
  });
});
