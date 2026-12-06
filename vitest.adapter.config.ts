import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { narrationFromDist, projects, SELF_REPORT } from './vitest.projects.ts';

// The adapter's tests, measured over the adapter's sources. scripts/coverage-adapter.ts runs it
// (pnpm coverage:adapter) and merges in what the runs the tests start collected. The plugin and
// the narration run from the build, outside what is measured.
export default defineConfig({
  plugins: [narrationFromDist()],
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    projects: projects(
      ['packages/vitest/test/**/*.test.ts'],
      [
        '**/node_modules/**',
        'packages/vitest/test/fixtures/**',
        'packages/vitest/test/packed.test.ts',
      ],
      [given(SELF_REPORT)],
    ),
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['packages/vitest/src/**/*.ts'],
      reporter: ['json'],
      reportsDirectory: 'coverage/adapter/workers',
    },
  },
});
