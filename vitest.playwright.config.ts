import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { narrationFromDist, projects, SELF_REPORT } from './vitest.projects.ts';

// The Playwright adapter's coverage gate (pnpm coverage:playwright). Its tests run the sources over
// fakes of Playwright's objects, since the runs its e2e tests start are processes of their own.
export default defineConfig({
  plugins: [narrationFromDist()],
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    projects: projects(
      ['packages/playwright/test/**/*.test.ts'],
      ['**/node_modules/**', 'packages/playwright/test/fixtures/**'],
      [given(SELF_REPORT)],
    ),
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['packages/playwright/src/**/*.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage/playwright',
      thresholds: { statements: 100, functions: 100, lines: 100 },
    },
  },
});
