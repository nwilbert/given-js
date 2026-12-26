// Hands the images of a recording to the main process, in a folder that it made for the run.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { join } from 'node:path';
import type { CapturedCase } from '../capture.ts';
import { invariant } from '../errors.ts';
import type { Image } from '../images.ts';
import { imagesOf, releaseImages } from './images.ts';

// As the worker finds them before it runs a test, which may replace them for a whole block.
const { existsSync, renameSync, rmSync, statSync, writeFileSync } = fs;

/**
 * Stages the images `recorded` names in `dir` and frees them. Returns those the runner has to carry
 * instead: all of them without a folder, or where it cannot be written to, as while a test fakes the
 * file system for a whole block.
 */
export function stageImages(recorded: CapturedCase | null, dir: string | null): Image[] {
  const images = imagesOf(recorded);
  if (!dir) return images;
  try {
    for (const image of images) stage(image, dir);
  } catch {
    return images;
  }
  releaseImages(recorded);
  return [];
}

/**
 * The workers of a run share the folder: each writes a file of its own and renames it into place, so
 * that none is ever half-written.
 */
function stage({ sha256, bytes }: Image, dir: string): void {
  const target = join(dir, sha256);
  if (statSync(target, { throwIfNoEntry: false })?.isFile()) return;
  const temporary = join(dir, randomUUID());
  writeFileSync(temporary, bytes);
  try {
    renameSync(temporary, target);
  } catch {
    // Windows can refuse it while another worker renames the same image into place.
    rmSync(temporary);
    invariant(existsSync(target), 'another worker staged the image');
  }
}
