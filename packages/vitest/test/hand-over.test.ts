// Drives the worker's recorder, so it runs without Given.js (WORKER_STATE_TESTS).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { type CapturedCase, enterBody, finishTest, startTest } from '@given-js/core/adapter';
import { PNG, PNG_SHA256 } from '../../../test/png.ts';
import { handOver } from '../src/images.ts';
import { attach, Then } from '../src/index.ts';

const CARRIED = { images: { [PNG_SHA256]: PNG.toString('base64') } };

/** What a test that attaches an image records. */
function recorded(): CapturedCase | null {
  startTest({ testId: 'test', name: 'test', scenario: true, row: null });
  enterBody();
  Then`the cart`;
  attach('Cart', PNG);
  return finishTest('test', false);
}

test('an image that cannot be staged is carried by each test that shares it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'given-hand-over-'));
  rmSync(dir, { recursive: true });
  const shared = recorded();
  expect(handOver(shared, { dir })).toEqual(CARRIED);
  expect(handOver(shared, { dir })).toEqual(CARRIED);
});

test('the tests that share an image carry it in base64, encoded once', () => {
  const shared = recorded();
  const encode = vi.spyOn(Buffer.prototype, 'toString');
  const carried = [handOver(shared, 'metadata'), handOver(shared, 'metadata')];
  const encoded = encode.mock.calls.filter(([encoding]) => encoding === 'base64');
  encode.mockRestore();
  expect(carried).toEqual([CARRIED, CARRIED]);
  expect(encoded).toHaveLength(1);
});

test('a run without a report hands over nothing, and frees the images too', () => {
  const unread = recorded();
  expect(handOver(unread, null)).toEqual({});
  expect(handOver(unread, 'metadata')).toEqual({});
  expect(handOver(null, 'metadata')).toEqual({});
});
