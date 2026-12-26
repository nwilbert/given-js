// The images beside a report: written before it and cleaned up after it, so that a run cut short
// leaves extra files and never a report without its images.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { invariant } from '../errors.ts';
import { ATTACHMENTS, hashOf, type ImageSource, isStoredName } from '../images.ts';
import { allSteps, type CellValue, type Report, type StepAttachment } from '../schema.ts';

/** Writes the images `report` names into its folder in `dir`, but those already there. */
export function storeImages(report: Report, dir: string, source: ImageSource): void {
  for (const [path, sha256] of namedImages(report)) {
    const file = join(dir, path);
    // By the hash, which repairs a file that Git or an editor changed: pytest-given refuses it.
    if (hashOfFile(file) === sha256) continue;
    const bytes = source(sha256);
    invariant(bytes, `the run handed over the image ${path}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
}

/**
 * Removes the images `report` no longer names, and the folder once it is empty. What cannot go
 * stays: it is only an extra file.
 */
export function pruneImages(report: Report, dir: string): void {
  const folder = join(dir, ATTACHMENTS);
  const named = namedImages(report);
  const files = attempt(() => readdirSync(folder)) ?? [];
  for (const file of files) {
    if (isStoredName(file) && !named.has(`${ATTACHMENTS}/${file}`)) {
      attempt(() => {
        unlinkSync(join(folder, file));
      });
    }
  }
  // Refused while it holds a file.
  attempt(() => {
    rmdirSync(folder);
  });
}

/** The hash of every image of the report's steps and parameter tables, by its path. */
function namedImages(report: Report): Map<string, string> {
  const images = new Map<string, string>();
  const add = (value: StepAttachment | CellValue): void => {
    if (typeof value !== 'object' || value === null || !('sha256' in value)) return;
    images.set(value.path, value.sha256);
  };
  for (const { steps, parameters } of report.scenarios) {
    for (const step of allSteps(steps)) step.attachments.forEach(add);
    for (const { values } of parameters?.cases ?? []) values.forEach(add);
  }
  return images;
}

function hashOfFile(file: string): string | null {
  const bytes = attempt(() => readFileSync(file));
  return bytes && hashOf(bytes);
}

function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}
