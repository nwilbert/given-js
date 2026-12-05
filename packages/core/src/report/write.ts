import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Report } from '../schema.ts';

/** The directory to write the report into: the option, else `GIVEN_OUTPUT`; null for neither. */
export function requestedOutput(option: string | undefined): string | null {
  const output = option ?? process.env.GIVEN_OUTPUT;
  return output === undefined || output === '' ? null : output;
}

/** Writes `report.json` into `dir`, creating it; returns the file's path. */
export function writeReport(report: Report, dir: string): string {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'report.json');
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
  return path;
}
