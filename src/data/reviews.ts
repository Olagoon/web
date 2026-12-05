import type { ProductReview } from './reviews-part1';

export type { ProductReview };

// Curated review content is retired: the previous hardcoded entries carried
// dates and "verified" flags that predate the site launch and cannot be
// substantiated, so no reviews are published until real customer reviews are
// collected through a verifiable channel. Part1/Part2 files are kept as
// archives only.
const productReviews: Record<string, ProductReview[]> = {};

export function getReviews(productId: string): ProductReview[] {
  return productReviews[productId] ?? [];
}

export function getRatingStats(productId: string): { avg: number; count: number } | null {
  const list = productReviews[productId];
  if (!list || list.length === 0) return null;
  const sum = list.reduce((acc, r) => acc + r.rating, 0);
  const avg = Math.round((sum / list.length) * 10) / 10;
  return { avg, count: list.length };
}
