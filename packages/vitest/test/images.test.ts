import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Report } from '@given-js/core/adapter';
import { Given, scenario, Then, When } from '@given-js/vitest';
import type { Reporter, TestModule } from 'vitest/node';
import { Gj } from '../../../glossary.generated.ts';
import { imageAttachments, imageProblems, imagesIn, readReport } from '../../../test/golden.ts';
import { validateReport } from '../../../test/validate.ts';
import { RunImages } from '../src/images.ts';
import type { ImageRoute } from '../src/meta.ts';
import { GivenReporter } from '../src/reporter.ts';
import { mergeFixtures, runFixtures, runner } from './run-fixtures.ts';

// Each test starts a Vitest run of its own.
vi.setConfig({ testTimeout: 30_000 });

let temp: string;

// A temp folder of the test's own shows what a run leaves there.
beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'given-vitest-images-'));
  for (const name of ['TMPDIR', 'TEMP', 'TMP']) vi.stubEnv(name, temp);
});

afterEach(() => {
  vi.unstubAllEnvs();
  staging.length = 0;
});

// What was staged once a run had started, by its reporter that follows Given.js's.
const staging: string[] = [];
const watchStaging: Reporter = {
  onTestRunStart() {
    staging.push(...staged());
  },
};

function staged(): string[] {
  return readdirSync(temp).filter((name) => name.startsWith('given-images-'));
}

/** The label of each image a report shows, with the text after its signature. */
function shown(dir: string, report: Report): string[] {
  const images = imagesIn(dir);
  const text = (sha256: string) =>
    Buffer.from(images[`${sha256}.png`] ?? '', 'base64')
      .subarray(8)
      .toString();
  return imageAttachments(report).map(({ label, sha256 }) => `${label}: ${text(sha256)}`);
}

const SHOWN = ['Kiosk: kiosk', 'Display: 1 €', 'Display: 2 €', 'Attempt: attempt 1'];

describe('a run that attaches images', () => {
  test('keeps those of each last attempt beside its report, and stages none beyond its end', async () => {
    const output = join(temp, 'reports');
    await runFixtures('images', ['images.test.ts'], {
      runner,
      reporters: [new GivenReporter({ output }), watchStaging],
    });
    const report = readReport(output);
    expect(validateReport(report)).toEqual([]);
    expect(imageProblems({ report, dir: output })).toEqual([]);
    expect(shown(output, report)).toEqual(SHOWN);
    expect(Object.keys(imagesIn(output))).toHaveLength(SHOWN.length);
    expect(staging).toHaveLength(1);
    expect(staged()).toEqual([]);
  });

  test('takes them from the metadata when a blob is written, staging none', async () => {
    const output = join(temp, 'reports');
    await runFixtures('images', ['images.test.ts'], {
      runner,
      reporters: [
        new GivenReporter({ output }),
        ['blob', { outputFile: join(temp, 'blob.json') }],
        watchStaging,
      ],
    });
    expect(shown(output, readReport(output))).toEqual(SHOWN);
    expect(staging).toEqual([]);
  });

  // Vitest's own API takes the blobs as an argument, which no config tells.
  test('takes them from the blobs a script merges', async () => {
    const [blobs, output] = [join(temp, 'blobs'), join(temp, 'reports')];
    await runFixtures('images', ['images.test.ts'], {
      runner,
      reporters: [new GivenReporter(), ['blob', { outputFile: join(blobs, 'all.json') }]],
    });
    await mergeFixtures('images', blobs, { runner, reporters: [new GivenReporter({ output })] });
    expect(shown(output, readReport(output))).toEqual(SHOWN);
    expect(staged()).toEqual([]);
  });

  test('keeps them where a whole block fakes the file system', async () => {
    const output = join(temp, 'reports');
    const [module] = await runFixtures('images', ['faked.test.ts'], {
      runner,
      reporters: [new GivenReporter({ output })],
    });
    expect(module?.state()).toBe('passed');
    expect(shown(output, readReport(output))).toEqual(['Empty: empty', 'Taken: taken']);
  });

  // As an editor or a script starts them; Vitest starts the second before it awaits the first.
  test('keeps them when another run starts before it ends', async () => {
    const output = join(temp, 'reports');
    const ended: string[][] = [];
    // Vitest ends a run on all its reporters at once, so another one could not tell.
    class Observed extends GivenReporter {
      override async onTestRunEnd(modules: readonly TestModule[]): Promise<void> {
        await super.onTestRunEnd(modules);
        ended.push(shown(output, readReport(output)));
        rmSync(output, { recursive: true });
      }
    }
    await runFixtures('images', ['images.test.ts'], {
      runner,
      overlapping: true,
      reporters: [new Observed({ output })],
    });
    expect(ended).toEqual([SHOWN, SHOWN, SHOWN]);
    expect(staged()).toEqual([]);
  });

  test('stages none without an output', async () => {
    const modules = await runFixtures('images', ['images.test.ts'], {
      runner,
      reporters: [new GivenReporter(), watchStaging],
    });
    expect(staging).toEqual([]);
    const tests = modules.flatMap((module) => [...module.children.allTests()]);
    expect(tests.map((each) => each.meta().givenResult?.images)).toEqual(
      tests.map(() => undefined),
    );
  });

  test(
    'Attaching bytes that are no image fails the run, even one that writes no report',
    scenario(),
    async () => {
      Given`a ${Gj.Scenario.l} that attaches the bytes of a text, and a ${Gj.Reporter.l} without an output`;
      const files = ['refused.test.ts'];
      const reporter = new GivenReporter();
      const previous = process.exitCode;
      try {
        When`Vitest runs it`;
        const [module] = await runFixtures('images', files, { runner, reporters: [reporter] });
        Then`the run fails`;
        expect(process.exitCode).toBe(1);
        Then`the message names the ${Gj.Attachment.l} and says what to pass instead`;
        const [refused] = module?.children.allTests() ?? [];
        expect(refused?.meta().givenResult?.refusals).toEqual([
          "cannot attach 'Kiosk': its bytes are no PNG, JPEG, GIF or WebP image. Pass { contentType: 'image/svg+xml' } for an SVG, or the text to show instead, as a string.",
        ]);
      } finally {
        process.exitCode = previous;
      }
    },
  );
});

const folder = { dir: expect.any(String) as string };

test.for<[string, Parameters<RunImages['start']>, ImageRoute]>([
  ['a run with an output', [{ reporters: [['default', {}]] }, 'reports'], folder],
  ['a run without', [{ reporters: [] }, null], null],
  ['a shard without a blob', [{ reporters: [], shard: { index: 1, count: 2 } }, 'reports'], null],
  [
    'a shard with a blob',
    [{ reporters: [['blob', {}]], shard: { index: 1, count: 2 } }, null],
    'metadata',
  ],
  ['a whole run with a blob', [{ reporters: [{}, ['blob', {}]] }, 'reports'], 'metadata'],
  ['a merge, which runs no worker', [{ reporters: [], mergeReports: 'blobs' }, 'reports'], null],
])('%s', ([, args, route]) => {
  const images = new RunImages();
  expect(images.start(...args)).toEqual(route);
  images.end();
});
