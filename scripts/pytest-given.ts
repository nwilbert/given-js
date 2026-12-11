// The pytest-given the scripts run, to render the examples' reports and the self-report, and to
// build the self-report's delta in CI: the locked one users get, whatever the environment names
// instead. `node scripts/pytest-given.ts <args>` runs it by hand.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { LOCKED_PYTEST_GIVEN } from '../packages/core/src/report/pytest-given.ts';

export const PYTEST_GIVEN_SCRIPT = 'packages/core/pytest-given/pytest-given.py';
export const PYTEST_GIVEN_VERSION = pinnedVersion();

const [uv = '', ...LOCKED] = LOCKED_PYTEST_GIVEN;

/** Runs pytest-given with `args`: why it failed, or null. */
export function pytestGiven(args: string[]): string | null {
  const result = spawnSync(uv, [...LOCKED, ...args], { encoding: 'utf8' });
  if (result.status === 0) return null;
  return result.error?.message ?? `${result.stdout}${result.stderr}`.trim();
}

function pinnedVersion(): string {
  const script = readFileSync(new URL(`../${PYTEST_GIVEN_SCRIPT}`, import.meta.url), 'utf8');
  const version = /"pytest-given==([^"]+)"/.exec(script)?.[1];
  if (version === undefined) throw new Error(`${PYTEST_GIVEN_SCRIPT} pins no pytest-given.`);
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = spawnSync(uv, [...LOCKED, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
}
