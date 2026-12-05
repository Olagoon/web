import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  test: {
    passWithNoTests: true,
    // Unit phase only — build-output tests live in tests/build/ and run via
    // `npm run test:build` after `npm run build` (they need dist/).
    include: ['tests/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
