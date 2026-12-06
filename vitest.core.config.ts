import { defineConfig } from 'vitest/config';

// Core's coverage gate (pnpm coverage:core). Core imports no test runner, so its own tests reach
// all of it; the adapter's tests would add only what their nested Vitest runs blur.
export default defineConfig({
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    include: ['packages/core/test/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'packages/core/test/fixtures/**'],
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['packages/core/src/**/*.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage/core',
      // pytest-given's --fail-under 100 counts lines; branches are not gated.
      thresholds: { statements: 100, functions: 100, lines: 100 },
    },
  },
});
