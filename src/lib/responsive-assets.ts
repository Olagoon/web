import responsiveManifest from '~/data/generated/responsive-variants';
import type { ResponsiveImageEntry } from '~/data/generated/responsive-variants';

const RESPONSIVE_WIDTHS = [480, 768, 1200, 1920];
const R2_BASE = (import.meta.env.PUBLIC_ASSETS_BASE_URL || 'https://assets.olagoon.com').replace(/\/+$/, '');

/**
 * Resolves a site image URL to its `/images/...` pathname so it can be looked
 * up in the variant manifest. Accepts both root-relative (`/images/...`) and
 * absolute (`https://assets.olagoon.com/images/...`) forms.
 */
function manifestPathFor(src: string): string | undefined {
  let pathname: string;
  if (src.startsWith('/images/')) {
    pathname = src;
  } else {
    try {
      const url = new URL(src);
      if (url.origin !== R2_BASE || !url.pathname.startsWith('/images/')) return undefined;
      pathname = url.pathname;
    } catch {
      return undefined;
    }
  }
  if (!/\.(?:jpe?g|png|webp|avif)$/i.test(pathname)) return undefined;
  return pathname;
}

function entryFor(src: string): ResponsiveImageEntry | undefined {
  const pathname = manifestPathFor(src);
  return pathname ? responsiveManifest[pathname] : undefined;
}

/** Emits variant URLs in the same form (relative/absolute) as the input src. */
function toSameForm(src: string, pathname: string): string {
  return src.startsWith('/images/') ? pathname : `${R2_BASE}${pathname}`;
}

/**
 * Builds a `srcset` restricted to widths that actually exist in R2 (per the
 * generated manifest). Returns undefined when the image has no variants or
 * none of the requested widths exist — callers then omit `srcset` and the
 * browser falls back to `src`.
 */
export function responsiveImageSrcset(src: string, widths?: number[]): string | undefined {
  const entry = entryFor(src);
  if (!entry || entry.variants.length === 0) return undefined;
  const wanted =
    Array.isArray(widths) && widths.length > 0
      ? entry.variants.filter((variant) => widths.includes(variant.width))
      : entry.variants;
  if (wanted.length === 0) return undefined;
  return wanted.map((variant) => `${toSameForm(src, variant.path)} ${variant.width}w`).join(', ');
}

/**
 * Rewrites `src` to the `-{width}w.webp` variant, but only when that exact
 * width exists in the manifest. Otherwise the original URL is returned
 * unchanged (prevents 404s for widths withoutEnlargement skipped).
 */
export function responsiveImageSrc(src: string, width?: number): string {
  const entry = entryFor(src);
  if (!width || !entry) return src;
  const match = entry.variants.find((variant) => variant.width === width);
  return match ? toSameForm(src, match.path) : src;
}

/** Intrinsic source dimensions from the manifest, for width/height attributes. */
export function responsiveImageSize(src: string): { width?: number; height?: number } {
  const entry = entryFor(src);
  return entry && entry.width > 0 ? { width: entry.width, height: entry.height } : {};
}

export { RESPONSIVE_WIDTHS };
