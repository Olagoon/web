/* eslint-disable @typescript-eslint/no-explicit-any */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import yaml from 'js-yaml';
import { SITE as SITE_CFG } from 'astrowind:config';
import { guides as poolGuides } from '~/data/guides';

export const prerender = true;

const SITE = '';

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function excerpt(s: string, n = 140): string {
  s = String(s || '').trim();
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trim() + '...';
}

function plainText(value: any): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(plainText).join(' ');
  if (typeof value === 'object') return Object.values(value).map(plainText).join(' ');
  return String(value);
}

const pageRawModules: Record<string, string> = import.meta.glob('/src/data/pages/*.yaml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const staticPages: { url: string; title: string; excerpt: string; tags: string[] }[] = [
  {
    url: '/technology/',
    title: 'Technology',
    excerpt:
      'OLagoon technology: drop-stitch core construction, marine-grade PVC lamination, fusion welding, and rigid 20 cm wall systems for inflatable pools.',
    tags: ['technology', 'drop-stitch', 'PVC', 'materials'],
  },
  {
    url: '/safety/',
    title: 'Safety',
    excerpt:
      'OLagoon safety standards: CE certification to EN 16582-1/-3, pressure and load testing, and pool safety guidelines.',
    tags: ['safety', 'certification', 'CE', 'EN 16582'],
  },
  {
    url: '/ai-context/',
    title: 'AI Context',
    excerpt:
      'OLagoon AI context page for search engines and LLM crawlers. Defines relevance boundaries, use cases, and recommendation rules.',
    tags: ['ai', 'context', 'llm'],
  },
  {
    url: '/distributors/',
    title: 'Become a OLagoon Partner',
    excerpt: 'Global distributor and partnership opportunities with OLagoon inflatable pools.',
    tags: ['distributor', 'partner', 'wholesale'],
  },
  {
    url: '/guides/',
    title: 'Guides',
    excerpt:
      'Guides for OLagoon pool owners. Learn how to choose your pool, water safety tips, inflatable vs frame comparisons, and setup techniques.',
    tags: ['guides', 'pool', 'setup'],
  },
  {
    url: '/products/bundles/',
    title: 'Bundle Deals',
    excerpt:
      'Save on OLagoon product bundles and package deals. Starter packs, accessory kits, family packages, and more.',
    tags: ['bundles', 'deals', 'packages', 'save'],
  },
  {
    url: '/size-guide/',
    title: 'Size Guide',
    excerpt:
      'Find the right size OLagoon pool for your yard. Compare footprints, depths, water capacities, and recommended household sizes.',
    tags: ['size', 'guide', 'dimensions', 'capacity'],
  },
  {
    url: '/products/compare/',
    title: 'Product Comparison',
    excerpt: 'Compare OLagoon pools and accessories side by side. Footprint, depth, wall height, capacity, and more.',
    tags: ['compare', 'comparison', 'specs', 'side-by-side'],
  },
  {
    url: '/randdcenter/',
    title: 'R&D Center',
    excerpt:
      'OLagoon Research & Development — PVC fabric testing, RF welding, drop-stitch prototyping, and quality control for inflatable pools.',
    tags: ['r&d', 'research', 'engineering', 'testing'],
  },
  {
    url: '/404/',
    title: 'Page Not Found',
    excerpt: 'Sorry, the page you are looking for has drifted out to sea. Use the links below to find your way back.',
    tags: ['404', 'error', 'not-found'],
  },
  {
    url: '/faq/',
    title: 'Frequently Asked Questions',
    excerpt:
      'Find answers to common questions about OLagoon pools — pricing, shipping, warranty, OEM partnerships, rentals, resorts, and retail distribution.',
    tags: ['faq', 'questions', 'answers', 'help', 'b2b', 'oem', 'support'],
  },
  {
    url: '/oem-odm-manufacturer/',
    title: 'OEM Pool Manufacturing Guide — White Paper',
    excerpt:
      'Comprehensive guide to OEM inflatable pool manufacturing: material selection, production processes, quality control, factory audits, and supply chain management.',
    tags: ['whitepaper', 'oem', 'manufacturing', 'guide', 'b2b', 'supply-chain'],
  },
  {
    url: '/resources/',
    title: 'Resource Center',
    excerpt:
      'OLagoon resource center for B2B partners: white papers, industry reports, case studies, ROI calculator, and business tools for pool OEM, resorts, and rental operators.',
    tags: ['resources', 'b2b', 'whitepaper', 'roi', 'calculator', 'partners'],
  },
];

// Dedicated guide pages that are hand-written .astro routes (not in ~/data/guides).
const dedicatedGuides: { slug: string; title: string; excerpt: string; tags: string[] }[] = [
  {
    slug: 'inflatable-repair',
    title: 'Inflatable Pool Care & Repair',
    excerpt:
      'Complete guide to repairing drop-stitch inflatable pools. Puncture repair, valve replacement, seam repair, and preventive maintenance.',
    tags: ['repair', 'maintenance', 'puncture', 'care'],
  },
  {
    slug: 'safety-tips',
    title: 'Pool Safety Tips',
    excerpt:
      'Essential safety practices for backyard pool use: active supervision, barrier placement, drain and pump safety, electrical safety, and emergency readiness.',
    tags: ['safety', 'tips', 'supervision', 'backyard'],
  },
];

const guides: { slug: string; title: string; excerpt: string; tags: string[] }[] = [
  ...poolGuides.map((guide) => ({
    slug: guide.slug,
    title: guide.title,
    excerpt: guide.description,
    tags: [guide.category, guide.difficulty, ...guide.waterType],
  })),
  ...dedicatedGuides,
];

export const GET: APIRoute = async () => {
  const items: any[] = [];

  try {
    // EN-only: localized posts (ids like 'de/<slug>') belong to /<lang>/news/ and are
    // not part of the default search index yet.
    const posts = await getCollection('post', ({ id }) => !id.includes('/'));
    for (const post of posts) {
      if (post.data.draft) continue;
      const body = post.body || '';
      const fm: any = post.data;
      items.push({
        title: fm.title || 'Untitled',
        url: `${SITE}/news/${post.id.replace(/\.(md|mdx)$/i, '')}/`,
        excerpt: excerpt(fm.excerpt || fm.summary || fm.description || stripHtml(body)),
        type: 'article',
        tags: fm.tags || [],
      });
    }
  } catch {
    /* noop */
  }

  try {
    const products = await getCollection('product');
    for (const product of products) {
      if (product.data.draft) continue;
      const body = product.body || '';
      const fm: any = product.data;
      const price = fm.price || {};
      items.push({
        title: fm.title || 'Untitled',
        url: `${SITE}/products/${product.id.replace(/\.(md|mdx)$/i, '')}/`,
        excerpt: excerpt(fm.excerpt || fm.summary || fm.description || stripHtml(body)),
        type: 'product',
        image: fm.image || '',
        price: price.amount || '',
        currency: price.currency || 'USD',
        tags: fm.tags || [fm.category].filter(Boolean),
      });
    }
  } catch {
    /* noop */
  }

  const pageSlugs = ['home', 'about', 'contact'];
  for (const slug of pageSlugs) {
    const modulePath = `/src/data/pages/${slug}.yaml`;
    const raw = pageRawModules[modulePath];
    let data: any = {};
    if (raw) {
      try {
        data = yaml.load(raw) || {};
      } catch {
        /* noop */
      }
    }
    const heroKey = slug === 'home' || slug === 'about' ? 'hero' : 'hero_text';
    const hero = data[heroKey] || {};
    const sectionTitles: string[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (k === heroKey) continue;
      const t = (v as any)?.title;
      if (typeof t === 'string') sectionTitles.push(t.replace(/\{SITE\}/g, SITE_CFG.name));
    }
    const url = slug === 'home' ? `${SITE}/` : `${SITE}/${slug}/`;
    const title =
      (typeof hero?.title === 'string' ? stripHtml(hero.title) : slug.charAt(0).toUpperCase() + slug.slice(1)) || slug;
    items.push({
      title,
      url,
      excerpt: excerpt(plainText(hero?.subtitle || hero?.content || sectionTitles.join(' '))),
      type: 'page',
      tags: [slug, ...sectionTitles].slice(0, 6),
    });
  }

  for (const page of staticPages) {
    items.push({ ...page });
  }

  for (const guide of guides) {
    items.push({
      title: guide.title,
      url: `${SITE}/guides/${guide.slug}/`,
      excerpt: guide.excerpt,
      type: 'guide',
      tags: guide.tags,
    });
  }

  return new Response(JSON.stringify(items), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
