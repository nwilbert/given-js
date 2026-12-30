// Moves what users may install in another version than ours, the test runners and Core's
// dependencies, to the newest release their ranges allow that is past the workspace's release age:
// `pnpm compat:update`, which the Compat workflow runs before the tests. It rewrites the manifests
// and the lockfile, so run it locally only in a checkout to throw away.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { pnpmCommand } from './pnpm.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

interface Manifest {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const { vitest = '' } = manifest('vitest').peerDependencies ?? {};
const ranges = {
  ...manifest('core').dependencies,
  ...manifest('playwright').peerDependencies,
  vitest,
  // Released with Vitest, and works only with its own version.
  '@vitest/coverage-v8': vitest,
};
const specs = Object.entries(ranges).map(([name, range]) => `${name}@${range}`);
pnpm(['update', '--recursive', ...specs]);
// What the run tests, for its log.
pnpm(['list', '--recursive', '--depth', '0', ...Object.keys(ranges)]);

function manifest(name: string): Manifest {
  const file = new URL(`../packages/${name}/package.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as Manifest;
}

function pnpm(args: string[]): void {
  const [file, fileArgs] = pnpmCommand(args, 'pnpm compat:update');
  const { error, status } = spawnSync(file, fileArgs, { cwd: ROOT, stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
