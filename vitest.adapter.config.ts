import { defineConfig } from 'vitest/config';

// The adapter's tests, measured over the adapter's sources. scripts/coverage-adapter.ts runs it
// (pnpm coverage:adapter) and merges in what the runs the tests start collected.
export default defineConfig({
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    include: ['packages/vitest/test/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      'packages/vitest/test/fixtures/**',
      'packages/vitest/test/packed.test.ts',
    ],
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['packages/vitest/src/**/*.ts'],
      reporter: ['json'],
      reportsDirectory: 'coverage/adapter/workers',
    },
  },
});
