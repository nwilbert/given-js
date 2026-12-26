// Drives the worker's recorder, so it runs without Given.js (WORKER_STATE_TESTS).
import fs, { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { CapturedCase } from '../src/capture.ts';
import { imagesOf } from '../src/record/images.ts';
import { stageImages } from '../src/record/staging.ts';
import { attach, Then } from '../src/record/steps.ts';
import { Staging } from '../src/report/staging.ts';
import { PNG, PNG_SHA256 } from '../../../test/png.ts';
import { record } from './recorder-support.ts';

const OTHER = 'b'.repeat(64);

let staging: Staging;
let dir: string;

beforeEach(() => {
  staging = new Staging();
  dir = staging.open();
});

afterEach(() => {
  staging.close();
});

function recorded(): CapturedCase {
  return record(() => {
    Then`the cart`;
    attach('Cart', PNG);
  });
}

test('an image is written once, for the main process to read back', () => {
  expect(stageImages(recorded(), dir)).toEqual([]);
  expect(stageImages(recorded(), dir)).toEqual([]);
  expect(readdirSync(dir)).toEqual([PNG_SHA256]);
  const source = staging.source(() => undefined);
  expect(source(PNG_SHA256)).toEqual(PNG);
  expect(source(OTHER)).toBeUndefined();
});

test('an image the runner carried is found too, with a folder or without', () => {
  const carried = (sha256: string) => (sha256 === OTHER ? PNG : undefined);
  expect(staging.source(carried)(OTHER)).toBe(PNG);
  const none = new Staging().source(carried);
  expect([none(OTHER), none(PNG_SHA256)]).toEqual([PNG, undefined]);
});

test('a staged image is freed, and staged for the later tests that share it', () => {
  const shared = recorded();
  stageImages(shared, dir);
  expect(imagesOf(shared)).toEqual([]);
  // Even where a later test's fake file system hides the folder.
  rmSync(dir, { recursive: true });
  expect(stageImages(shared, dir)).toEqual([]);
});

test('the runner has to carry an image without a folder, or one that is gone', () => {
  rmSync(dir, { recursive: true });
  const kept = recorded();
  const images = imagesOf(kept);
  expect(images).toHaveLength(1);
  expect(stageImages(kept, null)).toEqual(images);
  expect(stageImages(kept, dir)).toEqual(images);
  expect(imagesOf(kept)).toEqual(images);
  expect(existsSync(dir)).toBe(false);
});

test('a refused rename is fine once the image is there, and leaves no other file', () => {
  // A directory refuses the rename on every system, as Windows does while another worker renames.
  mkdirSync(join(dir, PNG_SHA256));
  expect(stageImages(recorded(), dir)).toEqual([]);
  expect(readdirSync(dir)).toEqual([PNG_SHA256]);
});

test('a folder that cannot be removed fails no run', () => {
  const { rmSync } = fs;
  Object.assign(fs, {
    rmSync: () => {
      throw new Error('EBUSY');
    },
  });
  syncBuiltinESMExports();
  try {
    expect(() => {
      staging.close();
    }).not.toThrow();
  } finally {
    Object.assign(fs, { rmSync });
    syncBuiltinESMExports();
    rmSync(dir, { recursive: true });
  }
});
