import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Report } from '../schema.ts';

/**
 * The directory to write the report into: `GIVEN_OUTPUT`, which sets it for one run, else the
 * option; null for neither.
 */
export function requestedOutput(option: string | undefined): string | null {
  const fromEnv = process.env.GIVEN_OUTPUT;
  if (fromEnv) return fromEnv;
  if (option) return option;
  return null;
}

/** Writes `report.json` into `dir`, creating it; returns the file's path. */
export function writeReport(report: Report, dir: string): string {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'report.json');
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
  return path;
}
