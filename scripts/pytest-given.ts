// The pytest-given the scripts run through uvx, to render the examples' reports and the self-report,
// and to build the self-report's delta in CI. `node scripts/pytest-given.ts <args>` runs it by hand.
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Renovate keeps this pin current (renovate.json's custom manager), with the same one in Core's
// report/render.ts.
export const PYTEST_GIVEN_VERSION = '0.7.1';
// pytest-given's dependencies as Core's render command resolves them: moved by hand, in both files.
const PYTEST_GIVEN_DEPENDENCIES_BEFORE = '2026-12-06T00:00:00Z';

const UVX = [
  '--quiet',
  '--exclude-newer',
  PYTEST_GIVEN_DEPENDENCIES_BEFORE,
  '--exclude-newer-package',
  'pytest-given=false',
  `pytest-given==${PYTEST_GIVEN_VERSION}`,
];

/** Runs pytest-given with `args`: why it failed, or null. */
export function pytestGiven(args: string[]): string | null {
  const result = spawnSync('uvx', [...UVX, ...args], { encoding: 'utf8' });
  if (result.status === 0) return null;
  return result.error?.message ?? `${result.stdout}${result.stderr}`.trim();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = spawnSync('uvx', [...UVX, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
}
