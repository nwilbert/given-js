// Merged shards may have run in other checkouts than the one that merges them.
import type { TestCase } from '@playwright/test/reporter';
import { recordingOf } from './recording.ts';
import { placeOf } from './test-cases.ts';

/** Moves a path from the checkout a test ran in to this one. */
export type Move = (path: string) => string;

/**
 * Playwright moves its own paths when it merges shards of another checkout, not ours or a stack's. A
 * test that never started has no recording to say where it was, and takes another's move.
 */
export function movesOf(tests: TestCase[]): (test: TestCase) => Move {
  const own = new Map<TestCase, Move>();
  // One for each checkout, however many tests ran there.
  const moves = new Map<string, Move>();
  for (const test of tests) {
    const recording = test.results.map(recordingOf).find((found) => found !== null);
    if (!recording) continue;
    const [from, to] = checkoutsOf(recording.file, placeOf(test).file);
    const key = JSON.stringify([from, to]);
    const move = moves.get(key) ?? moveBetween(from, to);
    moves.set(key, move);
    own.set(test, move);
  }
  const others: Move = (path) =>
    [...moves.values()].map((move) => move(path)).find((moved) => moved !== path) ?? path;
  return (test) => own.get(test) ?? others;
}

/** What the paths of one file start with in two checkouts, up to where they read alike. */
function checkoutsOf(from: string, to: string): [string, string] {
  const [old, now] = [from.split(SLASH), to.split(SLASH)];
  let alike = 0;
  while (alike < old.length && old.at(-1 - alike) === now.at(-1 - alike)) alike++;
  const end = (parts: string[]) => parts.slice(0, parts.length - alike).join('/').length;
  return [from.slice(0, end(old)), to.slice(0, end(now))];
}

function moveBetween(from: string, to: string): Move {
  if (from === to) return (path) => path;
  const slash = to.includes('\\') ? '\\' : '/';
  return (path) => {
    const rest = path.slice(from.length);
    const inside = path.startsWith(from) && (rest === '' || SLASH.test(rest.charAt(0)));
    return inside ? to + rest.replaceAll(/[\\/]/g, slash) : path;
  };
}

const SLASH = /[\\/]/;
