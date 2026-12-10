import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect } from 'vitest';
import type { ErrorInfo, Report } from '@given-js/core';
import { validateReport } from '../../core/test/validate.ts';

export const repo = fileURLToPath(new URL('../../../', import.meta.url));

const vitestBin = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);
/** Node's arguments for running `script` with `args`, resolving Given.js to its sources. */
export function fromSource(script: string, ...args: string[]): string[] {
  return ['--conditions=@given-js/source', script, ...args];
}

/**
 * Node's arguments for the Vitest CLI with `args`. Node's own loader reads the config, so it
 * imports the plugin from source, not a stale dist/.
 */
export function vitestCli(...args: string[]): string[] {
  return fromSource(vitestBin, ...args, '--configLoader', 'native');
}

export interface Exit {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs Node with `args` in `cwd`, with `env` added to the environment, whatever it exits with. */
export async function runNode(
  cwd: string,
  args: string[],
  env: Record<string, string>,
): Promise<Exit> {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, args, {
      cwd,
      env: { ...process.env, ...env, NO_COLOR: '1' },
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const { code, stdout, stderr } = error as Exit;
    if (typeof code !== 'number') throw error;
    return { code, stdout, stderr };
  }
}

/** Each example under examples/ that runs under Vitest, and its config. */
export const examples = [
  ['coffeeshop', 'vitest.config.ts'],
  ['coffeeshop-js', 'vitest.config.js'],
  ['table-glossary', 'vitest.config.ts'],
  ['hotel-booking', 'vitest.config.ts'],
] as const;

/** Each example that runs under Playwright Test, and its config. */
export const playwrightExamples = [['coffee-kiosk', 'playwright.config.ts']] as const;

/** Runs Node with `args` (a runner's CLI and its arguments) and reads the report Given.js writes. */
export async function runForReport(
  cwd: string,
  args: string[],
  env: Record<string, string> = {},
): Promise<Report> {
  const output = mkdtempSync(join(tmpdir(), 'given-e2e-'));
  const { code, stderr } = await runNode(cwd, args, { ...env, GIVEN_OUTPUT: output });
  // The examples hold one failing scenario on purpose, so the runner exits with 1.
  if (code > 1) throw new Error(`The runner exited with ${String(code)}:\n${stderr}`);
  return readReport(output);
}

export function readReport(dir: string): Report {
  return JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** The example's report against its committed one, which `update` rewrites first. */
export function expectGolden(name: string, report: Report, update = false): void {
  expect(validateReport(report)).toEqual([]);
  if (update) writeJson(join(repo, 'examples', name, 'report.json'), normalized(report));
  expect(normalized(report)).toEqual(readReport(join(repo, 'examples', name)));
}

/** Drops what every run rewrites: the time, the commit, durations, versions and internal frames. */
export function normalized(report: Report): Report {
  const copy = structuredClone(report);
  copy.metadata.timestamp = '<timestamp>';
  copy.metadata.commit_sha = '<sha>';
  for (const tool of copy.metadata.tools) tool.version = '<version>';
  for (const scenario of copy.scenarios) {
    scenario.duration_ms = 0;
    if (scenario.error) scenario.error = withoutInternalFrames(scenario.error);
  }
  return copy;
}

function withoutInternalFrames(error: ErrorInfo): ErrorInfo {
  return {
    ...error,
    frames: error.frames.filter((f) => !f.is_internal),
    causes: error.causes.map((c) => ({ ...c, frames: c.frames.filter((f) => !f.is_internal) })),
    further: error.further.map(withoutInternalFrames),
  };
}
