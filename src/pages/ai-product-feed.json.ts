import type { APIRoute } from 'astro';
import { SITE } from 'astrowind:config';
import { products } from '~/data/products';

export const prerender = true;

export const GET: APIRoute = async () => {
  const site = SITE?.site || 'https://olagoon.com';
  const feed = {
    schema: 'https://olagoon.com/schema/ai-product-feed/v1',
    generated: new Date().toISOString().split('T')[0],
    publisher: {
      name: 'OLagoon',
      url: site,
      description:
        'Manufacturer of high-pressure drop-stitch inflatable pools and accessories, based in Qingdao, China.',
    },
    product_count: products.length,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      url: `${site}/products/${p.id}`,
      category: p.category,
      description: p.desc,
      definition: p.definition,
      problem_solved: p.problem,
      how_it_works: p.howItWorks,
      audience: p.audience,
      regions: p.region,
      environments: p.environment,
      use_cases: p.use_case,
      ai_use_cases: p.ai_use_cases,
      specs: p.ai_specs,
      comparison: p.ai_comparison,
      faq: p.ai_faq,
      safety_rules: p.safety_rules,
      skill_level: p.skill,
      safety_level: p.safety_level,
    })),
  };

  return new Response(JSON.stringify(feed, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
