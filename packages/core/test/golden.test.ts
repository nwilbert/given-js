// The helper that holds an example's report to its committed one (test/golden.ts), where images
// come in: a screenshot's bytes differ from one platform to another.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, test } from 'vitest';
import {
  expectCommitted,
  imageProblems,
  imagesIn,
  readReport,
  writeJson,
  type Written,
} from '../../../test/golden.ts';
import { buildReport } from '../src/report/build.ts';
import { cases, context, literal, step } from './grouping-support.ts';

/** A run's report in a directory of its own, whose step attaches an image of `bytes`. */
function run(bytes: string, text = 'the page'): Written {
  const dir = mkdtempSync(join(tmpdir(), 'given-golden-'));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const image = { label: 'Page', contentType: 'image/png', sha256 } as const;
  const steps = [step('then', [literal(text)], { attachments: [image] })];
  const { report } = buildReport(cases('Looking', [{ cells: {}, steps }]), context);
  mkdirSync(join(dir, 'report.json.attachments'));
  writeFileSync(join(dir, 'report.json.attachments', `${sha256}.png`), bytes);
  writeJson(join(dir, 'report.json'), report);
  return { report, dir };
}

let committed: string;
const images = () =>
  Object.values(imagesIn(committed)).map((base64) => Buffer.from(base64, 'base64').toString());

beforeEach(() => {
  committed = mkdtempSync(join(tmpdir(), 'given-golden-committed-'));
  expectCommitted(committed, run('on macOS'), true);
});

describe('an example’s committed report', () => {
  test('holds the images a run wrote, under their real hashes', () => {
    expect(images()).toEqual(['on macOS']);
    expect(imageProblems({ report: readReport(committed), dir: committed })).toEqual([]);
  });

  test('is met by a run on another platform, which an update leaves alone', () => {
    const elsewhere = run('on Linux');
    expectCommitted(committed, elsewhere);
    expectCommitted(committed, elsewhere, true);
    expect(images()).toEqual(['on macOS']);
  });

  test('is updated with its image once anything else differs', () => {
    const changed = run('on Linux', 'the new page');
    expect(() => {
      expectCommitted(committed, changed);
    }).toThrow('to deeply equal');
    expectCommitted(committed, changed, true);
    expect(images()).toEqual(['on Linux']);
  });

  test.for<[string, (file: string) => void, string]>([
    [
      'missing',
      (file) => {
        rmSync(file);
      },
      'is missing',
    ],
    [
      'changed',
      (file) => {
        writeFileSync(file, 'edited');
      },
      'has the hash',
    ],
  ])('fails with its image %s, which an update restores', ([, damage, problem]) => {
    const [name = ''] = Object.keys(imagesIn(committed));
    damage(join(committed, 'report.json.attachments', name));
    expect(imageProblems({ report: readReport(committed), dir: committed })).toEqual([
      expect.stringContaining(problem),
    ]);
    const again = run('on Linux');
    expect(() => {
      expectCommitted(committed, again);
    }).toThrow('to deeply equal []');
    expectCommitted(committed, again, true);
    expect(images()).toEqual(['on Linux']);
  });

  test('is not met by a run whose own image is missing', () => {
    const broken = run('on macOS');
    rmSync(join(broken.dir, 'report.json.attachments'), { recursive: true });
    expect(() => {
      expectCommitted(committed, broken);
    }).toThrow('to deeply equal []');
  });
});
