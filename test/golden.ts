// Runs the examples under any runner, and holds their reports to the committed ones. Like the rest
// of this folder, it is for the tests of several packages.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { expect } from 'vitest';
import {
  allSteps,
  type ErrorInfo,
  type FileAttachment,
  type Report,
} from '../packages/core/src/schema.ts';
import { validateReport } from './validate.ts';

export const repo = fileURLToPath(new URL('../', import.meta.url));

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

/** Each example under examples/ and its config, by the runner it runs under. */
export const examples = {
  vitest: [
    ['coffeeshop', 'vitest.config.ts'],
    ['coffeeshop-js', 'vitest.config.js'],
    ['table-glossary', 'vitest.config.ts'],
    ['hotel-booking', 'vitest.config.ts'],
  ],
  playwright: [['coffee-kiosk', 'playwright.config.ts']],
} as const;

/** Runs Node with `args` (a runner's CLI and its arguments) and reads the report Given.js writes. */
export async function runForReport(
  cwd: string,
  args: string[],
  env: Record<string, string> = {},
): Promise<Written> {
  const output = mkdtempSync(join(tmpdir(), 'given-e2e-'));
  const { code, stderr } = await runNode(cwd, args, { ...env, GIVEN_OUTPUT: output });
  // The examples hold one failing scenario on purpose, so the runner exits with 1.
  if (code > 1) throw new Error(`The runner exited with ${String(code)}:\n${stderr}`);
  return { report: readReport(output), dir: output };
}

export function readReport(dir: string): Report {
  return JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
}

const IMAGES = 'report.json.attachments';

/** A report as read from the directory it was written into, which holds its images too. */
export interface Written {
  report: Report;
  dir: string;
}

/** The files in the report's folder of images, by name, their bytes in base64. */
export function imagesIn(dir: string): Record<string, string> {
  const folder = join(dir, IMAGES);
  const names = existsSync(folder) ? readdirSync(folder).sort() : [];
  return Object.fromEntries(
    names.map((name) => [name, readFileSync(join(folder, name), 'base64')]),
  );
}

/** Each image the report names whose file is missing or does not match its hash. */
export function imageProblems({ report, dir }: Written): string[] {
  return imageAttachments(report).flatMap(({ label, path, sha256 }) => {
    const file = join(dir, path);
    if (!existsSync(file)) return [`${label}: ${path} is missing`];
    const found = createHash('sha256').update(readFileSync(file)).digest('hex');
    return found === sha256 ? [] : [`${label}: ${path} has the hash ${found}`];
  });
}

/** Each image of the report's steps and parameter tables, as often as it shows. */
export function imageAttachments(report: Report): FileAttachment[] {
  return report.scenarios
    .flatMap(({ steps, parameters }) => [
      ...allSteps(steps).flatMap((step) => step.attachments),
      ...(parameters?.cases.flatMap((c) => c.values) ?? []),
    ])
    .filter((a) => typeof a === 'object' && a !== null && 'sha256' in a);
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** The example's report against its committed one, which `update` rewrites first. */
export function expectGolden(name: string, written: Written, update = false): void {
  expectCommitted(join(repo, 'examples', name), written, update);
}

/**
 * A report against the one committed in `dir`, whatever bytes their images hold, since a screenshot's
 * differ between platforms. So `update` leaves a report alone that differs in nothing else.
 */
export function expectCommitted(dir: string, written: Written, update = false): void {
  const { report } = written;
  expect(validateReport(report)).toEqual([]);
  expect(imageProblems(written)).toEqual([]);
  const compared = withoutHashes(normalized(report));
  if (update && !isDeepStrictEqual(compared, soundReport(dir))) {
    writeJson(join(dir, 'report.json'), normalized(report));
    rmSync(join(dir, IMAGES), { recursive: true, force: true });
    if (existsSync(join(written.dir, IMAGES))) {
      cpSync(join(written.dir, IMAGES), join(dir, IMAGES), { recursive: true });
    }
  }
  const golden = readReport(dir);
  expect(compared).toEqual(withoutHashes(golden));
  expect(imageProblems({ report: golden, dir })).toEqual([]);
}

/** The committed report as it is compared, or null for one to rewrite whatever it says. */
function soundReport(dir: string): Report | null {
  if (!existsSync(join(dir, 'report.json'))) return null;
  const report = readReport(dir);
  return imageProblems({ report, dir }).length > 0 ? null : withoutHashes(report);
}

function withoutHashes(report: Report): Report {
  const copy = structuredClone(report);
  for (const image of imageAttachments(copy)) {
    image.path = image.path.replace(image.sha256, '<sha256>');
    image.sha256 = '<sha256>';
  }
  return copy;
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
