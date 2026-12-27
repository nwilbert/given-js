import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { readReport } from '../../../test/golden.ts';
import { validateReport } from '../../../test/validate.ts';
import type { CapturedAttachment } from '../src/capture.ts';
import { GivenError } from '../src/errors.ts';
import { hashOf } from '../src/images.ts';
import { publishReport } from '../src/report/publish.ts';
import { cases, literal, reportedRun, step } from './grouping-support.ts';

const FOLDER = 'report.json.attachments';

/** Stands in for a PNG: only `attach` looks at what the bytes are. */
function png(text: string) {
  const bytes = Buffer.from(text);
  const sha256 = hashOf(bytes);
  const attachment: CapturedAttachment = { label: 'Cart', contentType: 'image/png', sha256 };
  return { bytes, sha256, file: `${sha256}.png`, attachment };
}

const [cart, till, cup] = [png('a cart'), png('a till'), png('a cup')];
const bytes = new Map([cart, till, cup].map((image) => [image.sha256, image.bytes]));
const source = (sha256: string) => bytes.get(sha256);

/** Publishes a scenario with a case per list, whose step attaches the list's images. */
async function publish(dir: string, ...images: CapturedAttachment[][]): Promise<void> {
  const results = cases(
    'Paying $euros €',
    images.map((attachments, i) => ({
      cells: { euros: String(i) },
      steps: [step('then', [literal('the cart shows it')], { attachments })],
    })),
  );
  await publishReport(results, reportedRun(results, source), {}, dir, (warning) => {
    throw new Error(warning);
  });
}

function temp(): string {
  return mkdtempSync(join(tmpdir(), 'given-report-images-'));
}

test(
  'An attached image lands in a folder beside the report, which names it by path and hash',
  scenario(),
  async () => {
    Given`a ${Gj.Scenario.l} whose ${Gj.Step.l} carries an image as an ${Gj.Attachment.l}`;
    const attachments = [cart.attachment];
    When`the ${Gj.Report.l} is published`;
    const dir = temp();
    await publish(dir, attachments);
    Then`the ${Gj.Attachment.l} names the image's file and its SHA-256`;
    const report = readReport(dir);
    expect(validateReport(report)).toEqual([]);
    expect(report.scenarios[0]?.steps[0]?.attachments).toEqual([
      {
        label: 'Cart',
        content_type: 'image/png',
        path: `${FOLDER}/${cart.file}`,
        sha256: cart.sha256,
      },
    ]);
    Then`the file holds the image`;
    expect(readFileSync(join(dir, FOLDER, cart.file))).toEqual(cart.bytes);
  },
);

test(
  'Writing a report again removes the images it no longer names, and no other file',
  scenario(),
  async () => {
    Given`a ${Gj.Report.l} with an image, in whose folder someone keeps files of their own`;
    const dir = temp();
    await publish(dir, [cart.attachment]);
    writeFileSync(join(dir, FOLDER, 'notes.txt'), 'mine');
    writeFileSync(join(dir, FOLDER, 'mine.png'), 'mine');
    When`the next run attaches another image instead`;
    await publish(dir, [till.attachment]);
    Then`the folder holds the new image, and the files that are no image of a ${Gj.Report.l}`;
    expect(readdirSync(join(dir, FOLDER)).sort()).toEqual(
      [till.file, 'mine.png', 'notes.txt'].sort(),
    );
  },
);

describe("the report's folder of images", () => {
  test('holds the images of a parameter table, each once', async () => {
    const dir = temp();
    await publish(dir, [cart.attachment], [till.attachment], [cart.attachment]);
    const report = readReport(dir);
    expect(validateReport(report)).toEqual([]);
    expect(report.scenarios[0]?.parameters?.columns.map((c) => c.kind)).toEqual([
      'param',
      'attachment',
    ]);
    expect(readdirSync(join(dir, FOLDER)).sort()).toEqual([cart.file, till.file].sort());
  });

  test("holds a nested step's image", async () => {
    const dir = temp();
    const child = step('given', [literal('a cup')], { attachments: [cup.attachment] });
    const results = cases('Sipping', [
      { cells: {}, steps: [step('given', [literal('a table')], { children: [child] })] },
    ]).map((result) => ({ ...result, row: null }));
    await publishReport(results, reportedRun(results, source), {}, dir, () => undefined);
    expect(readdirSync(join(dir, FOLDER))).toEqual([cup.file]);
  });

  test('has a file that no longer matches its hash written again, and a good one left', async () => {
    const dir = temp();
    await publish(dir, [cart.attachment, till.attachment]);
    const [changed, good] = [cart, till].map((image) => join(dir, FOLDER, image.file));
    if (!changed || !good) throw new Error('no paths');
    writeFileSync(changed, 'edited');
    utimesSync(good, 1000, 1000);
    await publish(dir, [cart.attachment, till.attachment]);
    expect(readFileSync(changed)).toEqual(cart.bytes);
    expect(statSync(good).mtimeMs).toBe(1_000_000);
  });

  test('goes with its last image', async () => {
    const dir = temp();
    await publish(dir, [cart.attachment]);
    await publish(dir, []);
    expect(readdirSync(dir)).toEqual(['report.json']);
  });

  test('keeps what cannot be removed, which is only an extra file', async () => {
    const dir = temp();
    const stuck = join(dir, FOLDER, cup.file);
    mkdirSync(join(stuck, 'inside'), { recursive: true });
    await publish(dir, []);
    expect(existsSync(stuck)).toBe(true);
    expect(existsSync(join(dir, 'report.json'))).toBe(true);
  });

  test.for<[string, object]>([
    ['a path for its hash', { sha256: '../../escaped' }],
    ['an unknown type', { contentType: 'text/html' }],
  ])('refuses an image that a blob gives %s, and writes nothing', async ([, edited]) => {
    const parent = temp();
    const attachment = { ...cart.attachment, ...edited };
    const steps = [step('then', [literal('x')], { attachments: [attachment] })];
    const results = cases('Paying', [{ cells: {}, steps }]);
    const run = reportedRun(results, () => cart.bytes);
    const published = publishReport(results, run, {}, join(parent, 'report'), () => undefined);
    await expect(published).rejects.toThrow(GivenError);
    expect(readdirSync(parent)).toEqual([]);
  });

  test('is not made by a run that writes no report', async () => {
    const steps = [step('then', [literal('x')], { attachments: [cart.attachment] })];
    const results = cases('Paying', [{ cells: {}, steps }]);
    const images = vi.fn(source);
    await publishReport(results, reportedRun(results, images), {}, null, () => undefined);
    expect(images).not.toHaveBeenCalled();
  });
});
