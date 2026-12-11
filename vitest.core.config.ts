import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { narrationFromDist, projects, SELF_REPORT } from './vitest.projects.ts';

// Core's coverage gate (pnpm coverage:core). Core imports no test runner, so its own tests reach
// all of it; the adapter's tests would add only what their nested Vitest runs blur. The plugin and
// the narration run from the build, outside what is measured.
export default defineConfig({
  plugins: [narrationFromDist()],
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    projects: projects(
      ['packages/core/test/**/*.test.ts'],
      ['**/node_modules/**', 'packages/core/test/fixtures/**'],
      [given(SELF_REPORT)],
    ),
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['packages/core/src/**/*.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage/core',
      // pytest-given's --fail-under 100 counts lines. Branches are not gated, as it gates none: many
      // a missed one is the `?? ''` that noUncheckedIndexedAccess demands where no index can miss,
      // and some arms run only from dist/.
      thresholds: { statements: 100, functions: 100, lines: 100 },
    },
  },
});
