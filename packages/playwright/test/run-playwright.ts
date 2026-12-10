import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Exit, runNode } from '../../vitest/test/golden.ts';

const cli = join(
  dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json')),
  'cli.js',
);

export function temp(name: string): string {
  return mkdtempSync(join(tmpdir(), `given-playwright-${name}-`));
}

export function fixture(name: string): string {
  return fileURLToPath(new URL(`fixtures/${name}/`, import.meta.url));
}

/** Runs the Playwright CLI in `cwd`, Given.js resolving to its sources in every process. */
export function playwright(
  cwd: string,
  args: string[],
  env: Record<string, string> = {},
): Promise<Exit> {
  // The workers inherit the variable; Playwright does not hand them Node's arguments.
  return runNode(cwd, [cli, ...args], {
    NODE_OPTIONS: '--conditions=@given-js/source',
    ...env,
  });
}

/** `playwright test` with `args`, its artifacts in the temp directory and any report in `output`. */
export function runTests(cwd: string, output: string, ...args: string[]): Promise<Exit> {
  return playwright(cwd, ['test', '--output', temp('results'), ...args], { GIVEN_OUTPUT: output });
}
