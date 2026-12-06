import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';
import { projects, SELF_REPORT } from './vitest.projects.ts';

// `pnpm test` loads this config natively under the source condition, so the plugin is Given.js's
// own sources too. GIVEN_SELF_REPORT=<dir> writes the self-report (pnpm self-report).
export default defineConfig({
  // Resolve workspace packages to their TypeScript sources, so tests need no build first.
  resolve: { conditions: ['@given-js/source'] },
  ssr: { resolve: { conditions: ['@given-js/source'] } },
  test: {
    // packed.test.ts needs dist/ and runs on its own (pnpm test:packed).
    projects: projects(
      ['packages/*/test/**/*.test.ts'],
      ['**/node_modules/**', 'packages/*/test/fixtures/**', 'packages/*/test/packed.test.ts'],
      [given(SELF_REPORT)],
    ),
    passWithNoTests: true,
  },
});
