import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FullConfig } from '@playwright/test/reporter';
import type { CapturedStep } from '@given-js/core/adapter';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import GivenReporter, { type GivenOptions } from '../src/reporter.ts';
import { imageProblems, imagesIn, readReport } from '../../../test/golden.ts';
import { type FakeTest, fakeConfig, fakeResult, fakeSuite, fakeTest } from './fakes.ts';
import { temp } from './run-playwright.ts';

let dir = '';
let printed: string[] = [];

beforeEach(() => {
  dir = temp('reporter');
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'coffee.spec.ts'), '');
  printed = [];
  vi.stubEnv('GIVEN_OUTPUT', undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
    printed.push(String(text));
    return true;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const reporterOf = (options: GivenOptions & { _mode?: 'merge' } = {}) =>
  new GivenReporter({ output: 'report', configDir: dir, ...options });

function run(reporter: GivenReporter, fake: Partial<FakeTest> = {}, config = fakeConfig()) {
  const file = join(dir, 'coffee.spec.ts');
  reporter.onBegin(config, fakeSuite(fakeTest({ title: 'Paying', file, ...fake })));
  return reporter.onEnd();
}

const written = () => existsSync(join(dir, 'report', 'report.json'));
const report = () => readReport(join(dir, 'report'));
const refusing = {
  results: [fakeResult({ errors: [{ message: 'GivenError: no step is open.' }] })],
};

/** An image, and the result of a test whose step names it. */
function attaching() {
  const file = join(dir, 'coffee.spec.ts');
  const body = Buffer.from('a cart');
  const sha256 = createHash('sha256').update(body).digest('hex');
  const step: CapturedStep = {
    phase: 'given',
    narration: { parts: [{ kind: 'literal', value: 'a cart' }] },
    children: [],
    attachments: [{ label: 'Cart', contentType: 'image/png', sha256 }],
  };
  const recorded = { steps: [step], unread: [] };
  return { file, body, sha256, result: fakeResult({}, { file, recorded, mirrored: {} }) };
}

describe('the reporter', () => {
  test("writes the report beside the config, and leaves printing to Playwright's own", async () => {
    const reporter = reporterOf({ title: 'Coffee', reportUrl: 'https://example.com/report.html' });
    expect(reporter.printsToStdio()).toBe(false);
    expect(await run(reporter)).toBeUndefined();
    expect(report()).toMatchObject({
      metadata: { title: 'Coffee', report_url: 'https://example.com/report.html' },
      scenarios: [{ id: 'coffee.spec.ts › Paying' }],
    });
    expect(printed).toEqual([]);
  });

  test('has the workers stage images in a folder that goes with the run', async () => {
    const { file, body, sha256, result } = attaching();
    const reporter = reporterOf();
    const paying = fakeTest({ title: 'Paying', file, results: [result] });
    reporter.onBegin(fakeConfig(), fakeSuite(paying));
    const staging = process.env.GIVEN_STAGING;
    if (!staging) throw new Error('no folder');
    // As a worker does.
    writeFileSync(join(staging, sha256), body);
    expect(await reporter.onEnd()).toBeUndefined();
    expect(imageProblems({ report: report(), dir: join(dir, 'report') })).toEqual([]);
    expect(Object.keys(imagesIn(join(dir, 'report')))).toEqual([`${sha256}.png`]);
    expect(process.env.GIVEN_STAGING).toBeUndefined();
    expect(existsSync(staging)).toBe(false);
  });

  test('removes that folder after a refusal too', async () => {
    const reporter = reporterOf();
    const file = join(dir, 'coffee.spec.ts');
    reporter.onBegin(fakeConfig(), fakeSuite(fakeTest({ title: 'Paying', file, ...refusing })));
    const staging = process.env.GIVEN_STAGING ?? '';
    expect(existsSync(staging)).toBe(true);
    expect(await reporter.onEnd()).toEqual({ status: 'failed' });
    expect(existsSync(staging)).toBe(false);
  });

  const shard = { current: 1, total: 2 };
  const unset = { output: undefined } as unknown as GivenOptions;
  test.for<[string, Partial<FullConfig>, GivenOptions, string | undefined]>([
    ['attach images for a blob', { reporter: [['blob', {}]] }, {}, undefined],
    ["attach images for a shard's blob", { reporter: [['blob', {}]], shard }, unset, undefined],
    ['drop the images of a shard without a blob', { shard }, {}, 'none'],
    ['drop the images of a run without an output', {}, unset, 'none'],
  ])('has the workers %s', async ([, config, options, staging]) => {
    vi.stubEnv('GIVEN_STAGING', 'left over from another run');
    const reporter = reporterOf(options);
    reporter.onBegin(fakeConfig(config), fakeSuite());
    expect(process.env.GIVEN_STAGING).toBe(staging);
    await reporter.onEnd();
    expect(process.env.GIVEN_STAGING).toBeUndefined();
  });

  test('finds an image that another test of the run holds, as it does for a worker fixture', async () => {
    const { file, body, sha256, result } = attaching();
    const names = fakeTest({ title: 'Names it', file, results: [result] });
    const holds = fakeTest({ title: 'Holds it', file, details: null });
    const image = { name: `_given-image:${sha256}`, contentType: 'image/png', body };
    holds.results = [fakeResult({ attachments: [image] })];
    const reporter = reporterOf();
    reporter.onBegin(fakeConfig(), fakeSuite(names, holds));
    expect(await reporter.onEnd()).toBeUndefined();
    expect(imageProblems({ report: report(), dir: join(dir, 'report') })).toEqual([]);
    expect(Object.keys(imagesIn(join(dir, 'report')))).toEqual([`${sha256}.png`]);
  });

  test('writes nothing for a listing, a shard, an unset output or a run that never began', async () => {
    await run(reporterOf(), { results: [] });
    await run(reporterOf(), {}, fakeConfig({ shard: { current: 1, total: 2 } }));
    const output = { output: undefined } as unknown as GivenOptions;
    expect(await run(reporterOf(output))).toBeUndefined();
    expect(await reporterOf().onEnd()).toBeUndefined();
    expect(written()).toBe(false);
  });

  test('hands the workers its locale, and no other reporter’s', () => {
    vi.stubEnv('GIVEN_LOCALE', 'left over from another run');
    reporterOf();
    expect(process.env.GIVEN_LOCALE).toBeUndefined();
    reporterOf({ locale: 'de-DE' });
    expect(process.env.GIVEN_LOCALE).toBe('de-DE');
  });

  test('a refusal fails the run and writes no report, in a shard too', async () => {
    const shard = fakeConfig({ shard: { current: 1, total: 2 } });
    expect(await run(reporterOf(), refusing)).toEqual({ status: 'failed' });
    expect(await run(reporterOf(), refusing, shard)).toEqual({ status: 'failed' });
    expect(printed[0]).toBe('Given.js: no step is open. (coffee.spec.ts › Paying)\n');
    expect(written()).toBe(false);
  });

  test('a test file that Given.js refused to load fails the run', async () => {
    const reporter = reporterOf();
    reporter.onError({ message: 'Error: not ours' });
    reporter.onError({ message: 'GivenError: scenario({ row }): a row is an object.' });
    expect(await reporter.onEnd()).toEqual({ status: 'failed' });
    expect(printed).toEqual(['Given.js: scenario({ row }): a row is an object.\n']);
  });

  test('a refused merge throws, which alone fails merge-reports', async () => {
    await expect(run(reporterOf({ _mode: 'merge' }), refusing)).rejects.toThrow(
      'no report was written',
    );
  });

  test('a report that cannot be built is refused, and another error is thrown', async () => {
    writeFileSync(join(dir, 'language.ts'), "throw new Error('broken');");
    const glossary = { module: 'language.ts' };
    expect(await run(reporterOf({ glossary }))).toEqual({ status: 'failed' });
    expect(printed[0]).toContain('cannot load the glossary module language.ts');
    // A file where the report's directory belongs.
    await expect(run(reporterOf({ output: 'package.json' }))).rejects.toThrow();
  });
});

describe('the narration lint', () => {
  test(
    'An error finding fails the Playwright run, and a merge by throwing',
    scenario(),
    async () => {
      Given`a passed ${Gj.Scenario.l} without ${Gj.Step.l.s}, and \`missing-phase\` set to error`;
      const failing = { enabled: true, rules: { 'missing-phase': 'error' } } as const;
      When`the ${Gj.Reporter.l} ends the run, and a merge of ${Gj.Shard.l.s}`;
      const status = await run(reporterOf({ lint: failing }));
      const merge = await run(reporterOf({ lint: failing, _mode: 'merge' })).then(
        () => null,
        (error: unknown) => error,
      );
      Then`the run fails`;
      expect(status).toEqual({ status: 'failed' });
      Then`the ${Gj.Report.l} is still written`;
      expect(written()).toBe(true);
      Then`the merge throws, saying the lint found errors`;
      expect(merge).toBeInstanceOf(Error);
      expect((merge as Error).message).toBe('the narration lint found errors.');
    },
  );

  test('a warning prints the summary and leaves the run passing', async () => {
    expect(await run(reporterOf({ lint: { enabled: true } }))).toBeUndefined();
    expect(printed).toEqual([
      'Given.js: narration lint (1 finding, 0 errors)\n',
      expect.stringContaining(
        'WARN  missing-phase  coffee.spec.ts › Paying  missing: Given, When, Then (',
      ),
    ]);
  });

  test('hands the workers whether to keep step call sites', () => {
    vi.stubEnv('GIVEN_STEP_SITES', 'left over from another run');
    reporterOf();
    expect(process.env.GIVEN_STEP_SITES).toBeUndefined();
    reporterOf({ lint: { enabled: true } });
    expect(process.env.GIVEN_STEP_SITES).toBe('1');
  });

  test('an unknown rule fails as the reporter is built', () => {
    expect(() => reporterOf({ lint: { rules: { nope: 'warn' } as never } })).toThrow(
      "unknown rule 'nope'",
    );
  });
});

describe('a Markdown glossary', () => {
  test('is in the report, and its module is generated before a test file loads', async () => {
    writeFileSync(
      join(dir, 'GLOSSARY.md'),
      '| Term | Meaning |\n|---|---|\n| Guest | A person who pays. |\n',
    );
    const glossary = { file: 'GLOSSARY.md', format: 'table', generate: 'pg.ts' } as const;
    const reporter = reporterOf({ glossary });
    const module = readFileSync(join(dir, 'pg.ts'), 'utf8');
    expect(module).toContain("import { term } from '@given-js/playwright';");
    expect(module).toContain('Do not edit: run `npx given glossary`.');
    await run(reporter);
    expect(report().glossary?.terms.map((t) => t.canonical)).toEqual(['Guest']);
  });

  test('without a Playwright config, paths start at the working directory', () => {
    expect(() => new GivenReporter()).not.toThrow();
  });
});
