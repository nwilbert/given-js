import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { ErrorInfo, Report } from '@given-js/core';

export const repo = fileURLToPath(new URL('../../../', import.meta.url));

/** Each example under examples/ and its Vitest config. */
export const examples = [
  ['coffeeshop', 'vitest.config.ts'],
  ['coffeeshop-js', 'vitest.config.js'],
  ['table-glossary', 'vitest.config.ts'],
  ['hotel-booking', 'vitest.config.ts'],
] as const;

/** Runs Node with `args` (the Vitest CLI and its arguments) and reads the report Given.js writes. */
export async function runForReport(cwd: string, args: string[]): Promise<Report> {
  const output = mkdtempSync(join(tmpdir(), 'given-e2e-'));
  await promisify(execFile)(process.execPath, args, {
    cwd,
    env: { ...process.env, GIVEN_OUTPUT: output, NO_COLOR: '1' },
  }).catch((error: unknown) => {
    // The examples hold one failing scenario on purpose, so Vitest exits with 1.
    if ((error as { code?: number }).code !== 1) throw error;
  });
  return readReport(output);
}

export function readReport(dir: string): Report {
  return JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function goldenPath(name: string): string {
  return join(repo, 'examples', name, 'report.json');
}

export function readGolden(name: string): Report {
  return JSON.parse(readFileSync(goldenPath(name), 'utf8')) as Report;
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
