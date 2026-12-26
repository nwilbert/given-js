// What the Vitest adapter's coverage gate (pnpm coverage:vitest) collects beyond the tests' own workers:
// the Vitest runs a test starts in its process. It stays off unless scripts/coverage-vitest.ts
// names a directory for it.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const nested = process.env.GIVEN_NESTED_COVERAGE;
const sources = `${fileURLToPath(new URL('../src/', import.meta.url)).replaceAll('\\', '/')}**/*.ts`;

/** A nested run's coverage options: its own JSON, which the gate merges with the rest. */
export function nestedCoverage(): { coverage?: Record<string, unknown> } {
  if (!nested) return {};
  return {
    coverage: {
      enabled: true,
      provider: 'v8',
      include: [sources],
      allowExternal: true,
      // The fixtures fail on purpose.
      reportOnFailure: true,
      reportsDirectory: join(nested, randomUUID()),
      reporter: ['json'],
    },
  };
}
