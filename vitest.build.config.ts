import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

// Post-build test phase: validates generated artifacts in dist/ (sitemap,
// robots, canonical/hreflang/JSON-LD). Run after `npm run build` via
// `npm run test:build`; CI and Deploy both execute it after the build step.
export default defineConfig({
  test: {
    include: ['tests/build/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
