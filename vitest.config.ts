import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolve workspace packages to their TypeScript sources, so tests need no build first.
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    // packed.test.ts needs dist/ and runs on its own (pnpm test:packed).
    exclude: [
      '**/node_modules/**',
      'packages/*/test/fixtures/**',
      'packages/*/test/packed.test.ts',
    ],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
