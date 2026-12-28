import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import type { Report, Scenario } from '@given-js/core/adapter';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import { validateReport } from '../../../test/validate.ts';
import {
  examples,
  expectGolden,
  imageProblems,
  imagesIn,
  normalized,
  readReport,
  repo,
  runForReport,
} from '../../../test/golden.ts';
import { cli, fixture, fromSource, playwright, runTests, temp } from './run-playwright.ts';

const TIMEOUT = { timeout: 120_000 };

interface Run {
  report: Report;
  stdout: string;
  stderr: string;
}

const runs = new Map<string, Promise<Run>>();

/** A fixture suite's report, from one run however many tests read it. */
function report(name: string, ...args: string[]): Promise<Run> {
  const key = [name, ...args].join(' ');
  const run = runs.get(key) ?? runFixture(name, args);
  runs.set(key, run);
  return run;
}

/** Runs a fixture suite and returns its report, which the schema accepts. */
async function runFixture(name: string, args: string[]): Promise<Run> {
  const output = temp(name);
  const { code, stdout, stderr } = await runTests(fixture(name), output, ...args);
  if (!existsSync(join(output, 'report.json'))) {
    throw new Error(`no report, exit ${String(code)}:\n${stdout}${stderr}`);
  }
  const written = readReport(output);
  expect(validateReport(written)).toEqual([]);
  return { report: written, stdout, stderr };
}

function titled(report: Report, text: string): Scenario {
  const found = report.scenarios.find((s) => s.narration.text === text);
  if (!found) throw new Error(`no scenario "${text}"`);
  return found;
}

/** The steps Playwright shows for the test `title`, as the fixtures' tree reporter prints them. */
function treeOf(stdout: string, title: string): string[] | undefined {
  const trees = stdout
    .split('\n')
    .filter((line) => line.startsWith('TREE '))
    .map((line) => JSON.parse(line.slice(5)) as [string, string[]]);
  return new Map(trees).get(title);
}

function table(scenario: Scenario) {
  const columns = scenario.parameters?.columns.map((c) => c.name);
  const cases = scenario.parameters?.cases.map((c) => [c.id, ...c.values]);
  return { columns, cases };
}

describe.for(examples.playwright)('the %s example', ([name, config]) => {
  // With the narration lint on, which keeps the steps' call sites and never changes the report.
  test('writes the committed report', TIMEOUT, async () => {
    const args = ['test', '--output', temp('results'), '--config', join('examples', name, config)];
    const written = await runForReport(repo, [cli, ...args], { ...fromSource, GIVEN_LINT: 'true' });
    expectGolden(name, written, process.env.UPDATE_GOLDEN !== undefined);
  });
});

describe('a run of the outcomes suite', () => {
  test("reports each of Playwright's outcomes as a status", TIMEOUT, async () => {
    const { report: written } = await report('outcomes');
    const outcomes = written.scenarios.map((s) => [
      s.narration.text,
      s.status,
      s.error?.message.split('\n')[0] ?? s.reason,
    ]);
    expect(outcomes).toEqual([
      ['passes', 'passed', null],
      ['fails', 'failed', 'expect(received).toBe(expected) // Object.is equality'],
      ['fails with a cause', 'failed', 'broken'],
      ['times out', 'failed', 'Test timeout of 300ms exceeded.'],
      ['a broken fixture', 'error', 'no water'],
      ['a broken afterEach', 'error', 'left dirty'],
      ['a broken body and afterEach', 'failed', 'body'],
      [
        'a hung afterEach',
        'error',
        'Test timeout of 3000ms exceeded while running "afterEach" hook.',
      ],
      ['a broken beforeAll', 'error', 'no power'],
      ['never reached', 'skipped', 'did not run'],
      ['fails as expected', 'xfailed', null],
      ['passes unexpectedly', 'failed', 'Expected to fail, but passed.'],
      ['skipped', 'skipped', null],
      ['skipped in its body', 'skipped', 'out of beans'],
      ['fixme', 'skipped', null],
    ]);
    // The teardown that hung used up the time Playwright gives the others.
    expect(titled(written, 'a hung afterEach').steps).toHaveLength(1);
    const passes = titled(written, 'passes');
    expect(passes.tags).toEqual(['checkout', 'slow']);
    expect(passes.steps.map((s) => [s.phase, s.narration.text])).toEqual([
      ['given', 'a clean cup'],
      ['given', 'a coffee machine'],
      ['when', 'I brew 2 coffees'],
      ['then', 'I have 2 coffees'],
    ]);
  });

  test(
    "A step shows in Playwright's step tree, at its own line",
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a ${gj.scenario} with ${gj.step.s} in a hook, a fixture, a \`test.step\` and its body`;
      const suite = 'outcomes';
      When`Playwright runs it`;
      const { stdout } = await report(suite);
      Then`its ${gj.stepTree} holds every ${gj.step} in order, at its ${gj.callSite}, and nests the one in the \`test.step\` under it`;
      expect(treeOf(stdout, 'passes')).toEqual([
        'Given a clean cup @23',
        'Given a coffee machine @6',
        'brew 2 @15',
        '  When I brew 2 coffees @16',
        'Then I have 2 coffees @28',
      ]);
    },
  );

  test(
    'steps in parallel test.steps nest in the tree, and are recorded as they ran',
    TIMEOUT,
    async () => {
      const { report: written, stdout } = await report('steps');
      expect(treeOf(stdout, 'in parallel')).toEqual([
        'Given a full tank @7',
        'robusta @17',
        '  When I grind robusta @18',
        '  When I tamp robusta @20',
        'arabica @17',
        '  When I grind arabica @18',
        '  When I tamp arabica @20',
        'Then both are ground @30',
      ]);
      expect(titled(written, 'in parallel').steps.map((s) => s.narration.text)).toEqual([
        // A beforeAll's step lands nowhere.
        'a full tank',
        'I grind robusta',
        'I grind arabica',
        'I tamp arabica',
        'I tamp robusta',
        'both are ground',
      ]);
    },
  );

  test(
    "`fmt` formats in the locale the reporter's options name",
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a ${gj.reporter} with the locale de-DE, and a ${gj.step} that formats a price with \`fmt\``;
      const suite = 'steps';
      When`Playwright runs it`;
      const { report: written } = await report(suite);
      Then`the ${gj.step} reads the price as de-DE writes it, though a ${gj.worker} formatted it`;
      expect(titled(written, 'a price').steps.map((s) => s.narration.text)).toEqual([
        'it costs 1.234,50\u00a0€',
      ]);
    },
  );

  test(
    'A lint finding points at the line a worker recorded its step at',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a ${gj.glossary} that avoids "client", and a ${gj.step} that says it`;
      const suite = 'lint';
      When`Playwright runs it with the ${gj.narrationLint} on`;
      const { stderr } = await report(suite);
      Then`the ${gj.lintFinding} names the ${gj.step}'s line, which the ${gj.worker} kept`;
      expect(stderr).toContain('Given.js: narration lint (1 finding, 0 errors)');
      expect(stderr).toMatch(
        /WARN {2}avoided-word .* step text uses 'client', .* \(lint\.spec\.ts:6\)/,
      );
    },
  );

  test('--list writes no report', TIMEOUT, async () => {
    const output = temp('list');
    expect((await runTests(fixture('outcomes'), output, '--list')).code).toBe(0);
    expect(existsSync(join(output, 'report.json'))).toBe(false);
  });
});

test('a refused run fails, names each refusal once and writes no report', TIMEOUT, async () => {
  const output = temp('refused');
  const { code, stderr } = await runTests(fixture('refused'), output);
  expect(code).toBe(1);
  expect(existsSync(join(output, 'report.json'))).toBe(false);
  const refusals = stderr.split('\n').filter((line) => line.startsWith('Given.js: '));
  expect(refusals).toEqual([
    expect.stringContaining('a step ("When I pay early") before the test body'),
    expect.stringContaining('a step ("Then it is late") after the test body'),
    expect.stringMatching(/attach\(\) needs an open step.*› swallows a refusal\)/),
    expect.stringMatching(/attach\(\) needs an open step.*› refused once\)/),
    expect.stringContaining("› on Playwright's own test)"),
    expect.stringContaining("› expected to fail on Playwright's own test)"),
    expect.stringMatching(/lost its annotation.*› lost\)/),
    expect.stringMatching(
      /a row on a test\.describe's scenario.*› rinsing 1 › a row on its describe\)/,
    ),
  ]);
});

describe('loops', () => {
  test(
    'The tests a loop declares are one scenario with a parameter table',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a loop that declares one test per ${gj.row}, each with \`scenario({ row })\``;
      const suite = 'loops';
      When`Playwright runs the tests`;
      const { report: written } = await report(suite);
      Then`the ${gj.report} holds one ${gj.scenario}, whose ${gj.parameterTable} has a ${gj.case} per ${gj.row}`;
      expect(table(titled(written, 'Paying {euros} euros, coffee {served / refused}'))).toEqual({
        columns: ['euros', 'served', 'change'],
        cases: [
          ['a-euro-short', '1', false, '-100'],
          ['2, true', '2', true, '0'],
        ],
      });
      // Around a describe without a title, with a hook of its own per row.
      expect(table(titled(written, 'Rinsing {cups} cups')).cases).toEqual([
        ['1', '1'],
        ['3', '3'],
      ]);
      // With an annotation of the test's own beside the scenario's.
      expect(table(titled(written, 'Stirring {sugars} sugars')).cases).toEqual([
        ['1', '1'],
        ['2', '2'],
      ]);
      // Skipped before they started, so no worker recorded them.
      const weighing = titled(written, 'Weighing {grams} g');
      expect([weighing.status, table(weighing).cases]).toEqual([
        'skipped',
        [
          ['7', '7'],
          ['9', '9'],
        ],
      ]);
    },
  );

  test(
    'A case whose setup failed joins the table of the others, even where it lacks one of their steps',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a ${gj.scenario} with two hooks, the first of which fails for one ${gj.row} before its ${gj.step}`;
      const suite = 'loops';
      When`Playwright runs it, and the second hook in spite of the failure`;
      const { report: written } = await report(suite);
      const boiling = titled(written, 'Boiling {liters} liters');
      Then`the ${gj.parameterTable} shows that ${gj.case} as an error`;
      expect(boiling.parameters?.cases.map((c) => [c.id, c.status])).toEqual([
        ['2', 'passed'],
        ['0', 'error'],
      ]);
      Then`the ${gj.scenario} shows every ${gj.step} of the ${gj.case} that passed`;
      expect(boiling.steps.map((s) => s.narration.text)).toEqual([
        'a filled tank',
        'a clean cup',
        'I boil {liters} liters',
      ]);
    },
  );

  test(
    'a titled describe per row, a title not read and a test without a row stay apart',
    TIMEOUT,
    async () => {
      const { report: written } = await report('loops');
      const texts = written.scenarios.map((s) => s.narration.text);
      expect(texts.filter((text) => text === 'fills {size}')).toHaveLength(2);
      for (const beans of ['robusta', 'arabica']) {
        expect(titled(written, `Grinding ${beans}`).case_identity).toBeNull();
        expect(titled(written, `Roasting ${beans}`).case_identity?.id).toBe(beans);
        expect(titled(written, `Brewing ${beans}`).case_identity?.id).toBe(beans);
      }
    },
  );
});

describe('titles', () => {
  test('show the term refs their handles name, beside constants and rows', TIMEOUT, async () => {
    const { report: written, stdout } = await report('titles');
    const guest = (display: string) => ({ term_id: 'guest', display });
    expect(written.scenarios.map((s) => s.narration.parts)).toMatchObject([
      [
        { value: 'A ' },
        guest('guest'),
        { value: ' books 3 ' },
        { term_id: 'room', display: 'rooms' },
      ],
      [{ value: 'A ' }, guest('client'), { value: ' waits' }],
      [
        { value: 'A ' },
        guest('guest'),
        { value: ' stays ' },
        { column_id: 'nights' },
        { value: ' nights and ' },
        { column_id: 'paid', phrases: { true: 'pays', false: 'owes' } },
      ],
    ]);
    expect(written.scenarios[0]?.id).toMatch(/ › A guest books 3 rooms$/);
    expect(stdout).toContain('A guest stays 1 nights and pays');
  });
});

describe('projects', () => {
  test(
    'A scenario that ran in several projects takes the project as its first parameter',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`two ${gj.project.s} that run one suite, after a setup ${gj.project}`;
      const suite = 'projects';
      When`Playwright runs them all`;
      const { report: written } = await report(suite);
      Then`the setup's ${gj.scenario} ran in one ${gj.project}, so it has no ${gj.parameterTable}`;
      expect(titled(written, 'Turning on the power').parameters).toBeNull();
      Then`the ${gj.parameterTable} of every other ${gj.scenario} starts with the ${gj.project}`;
      expect(table(titled(written, 'Buying a coffee'))).toEqual({
        columns: ['project', 'name'],
        cases: [
          ['desktop', 'desktop', 'desktop'],
          ['phone', 'phone', 'phone'],
        ],
      });
      const paying = titled(written, 'Paying {euros}');
      expect(table(paying).cases).toEqual([
        ['desktop, a-euro-short', 'desktop', '1'],
        ['desktop, 2', 'desktop', '2'],
        ['phone, a-euro-short', 'phone', '1'],
        ['phone, 2', 'phone', '2'],
      ]);
      expect(paying.parameters?.cases[0]?.node_id).toMatch(/^desktop › .* › Paying 1 \[desktop, /);
    },
  );

  test(
    "A worker fixture's step is first in every scenario that uses it, however the workers share them",
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`${gj.scenario.s} that use a fixture Playwright sets up once per ${gj.worker}, directly, through a hook or through another fixture`;
      const suite = 'worker-fixtures';
      const runs = [['--workers=1'], ['--workers=4', '--fully-parallel']];
      for (const args of runs) {
        When`it runs with ${args.join(' ')}`;
        const { report: written, stderr } = await report(suite, ...args);
        const steps = (title: string) => titled(written, title).steps.map((s) => s.narration.text);
        Then`each ${gj.scenario} narrates the fixture's ${gj.step.s} before its own, in every ${gj.case}`;
        expect(steps('Paying {euros}')).toEqual([
          'a full tank',
          expect.stringContaining('beans in hopper'),
          'a clean machine',
          'a cup',
          'I pay {euros}',
        ]);
        expect(titled(written, 'Paying {euros}').parameters?.cases).toHaveLength(6);
        expect(steps('Emptying')).toEqual(['a full tank', 'a clean machine', 'I empty it']);
        expect(steps('Rinsing')).toEqual(['a full tank', 'a clean machine', 'I rinse it']);
        Then`so does one whose setup failed softly, since its body ran`;
        expect(steps('Reading the gauge')).toEqual([
          'a full tank',
          'a clean machine',
          'I read the gauge',
        ]);
        Then`a test whose function is declared in another file is warned of`;
        expect(steps('Descaling')).toEqual(['a clean machine', 'I descale it']);
        expect(stderr.split('\n').filter((line) => line.startsWith('Given.js: '))).toEqual([
          'Given.js: could not read which fixtures the test at test/fixtures/worker-fixtures/tank.spec.ts:36 uses (its function is not declared in its file), so the steps of a worker fixture it uses stay in the test that set it up.',
        ]);
      }
    },
  );

  test('--repeat-each adds no case', TIMEOUT, async () => {
    const { report: written } = await report('projects', '--repeat-each=2');
    expect(titled(written, 'Paying {euros}').parameters?.cases).toHaveLength(4);
  });
});

describe('shards', () => {
  /** Runs one shard of a suite, or all of it, into a blob in `blobs`. */
  async function blob(
    suite: string,
    blobs: string,
    name: string,
    ...args: string[]
  ): Promise<void> {
    // Playwright empties the directory of each run's blob.
    const dir = temp('blob');
    const run = ['test', '--output', temp('results'), '--reporter=blob', ...args];
    await playwright(fixture(suite), run, {
      PLAYWRIGHT_BLOB_OUTPUT_DIR: dir,
      PLAYWRIGHT_BLOB_OUTPUT_NAME: name,
    });
    copyFileSync(join(dir, name), join(blobs, name));
  }

  async function merge(suite: string, blobs: string, output: string) {
    const args = ['merge-reports', '--config', 'playwright.config.ts', blobs];
    return playwright(fixture(suite), args, { GIVEN_OUTPUT: output });
  }

  test(
    'Merged Playwright shards write the report an unsharded run writes',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a suite run as two ${gj.shard.s}, which split the tests of its loops`;
      const blobs = temp('blobs');
      await blob('loops', blobs, 'one.zip', '--shard=1/2');
      await blob('loops', blobs, 'two.zip', '--shard=2/2');
      When`\`playwright merge-reports\` merges their blobs`;
      const output = temp('merged');
      await merge('loops', blobs, output);
      Then`it writes the ${gj.report} an unsharded run of the suite writes`;
      const { report: unsharded } = await report('loops');
      expect(normalized(readReport(output))).toEqual(normalized(unsharded));
    },
  );

  test(
    'a setup project, which every shard runs, is in the merged report once',
    TIMEOUT,
    async () => {
      const blobs = temp('blobs');
      await blob('projects', blobs, 'one.zip', '--shard=1/2');
      await blob('projects', blobs, 'two.zip', '--shard=2/2');
      const output = temp('merged');
      const { code, stderr } = await merge('projects', blobs, output);
      expect([code, stderr]).toEqual([0, '']);
      const { report: unsharded } = await report('projects');
      expect(normalized(readReport(output))).toEqual(normalized(unsharded));
    },
  );

  test(
    'Images reach the report of merged Playwright shards as they reach that of one run',
    { ...scenario(), ...TIMEOUT },
    async () => {
      Given`a suite whose tests attach images, one of them in a fixture set up once per ${gj.worker}`;
      const suite = 'images';
      Given`two ${gj.shard.s} of it, each writing a blob`;
      const blobs = temp('blobs');
      await Promise.all(
        [1, 2].map((n) => blob(suite, blobs, `${String(n)}.zip`, `--shard=${String(n)}/2`)),
      );
      When`\`playwright merge-reports\` merges the blobs`;
      const output = temp('merged');
      await merge(suite, blobs, output);
      Then`the ${gj.report} and the images beside it are those of an unsharded run`;
      const whole = temp('whole');
      expect((await runTests(fixture(suite), whole)).code).toBe(0);
      const merged = readReport(output);
      expect(validateReport(merged)).toEqual([]);
      expect(normalized(merged)).toEqual(normalized(readReport(whole)));
      expect(imageProblems({ report: merged, dir: output })).toEqual([]);
      expect(imagesIn(output)).toEqual(imagesIn(whole));
      Then`each test that uses the fixture shows its image`;
      for (const title of ['Paying {euros} €', 'Leaving']) {
        const [first] = titled(merged, title).steps;
        expect(first?.attachments.map((a) => a.label)).toEqual(['Kiosk']);
      }
      Then`a retried test shows the image of its last attempt alone`;
      const attempts = Object.values(imagesIn(output))
        .map((base64) => Buffer.from(base64, 'base64').toString())
        .filter((svg) => svg.includes('attempt'));
      expect(attempts).toEqual([expect.stringContaining('attempt 1')]);
      expect(Object.keys(imagesIn(output))).toHaveLength(5);
    },
  );

  test(
    'a run stages its images, and carries them where it writes a blob too',
    TIMEOUT,
    async () => {
      const suite = fixture('images');
      const reporter = fileURLToPath(new URL('../src/reporter.ts', import.meta.url));
      const run = (output: string, builtin: string, env: Record<string, string>) => {
        const args = ['test', '--output', temp('results'), `--reporter=${builtin},${reporter}`];
        return playwright(suite, args, { GIVEN_OUTPUT: output, ...env });
      };
      const [staged, carried, blobs, results] = ['staged', 'carried', 'blobs', 'json'].map(temp);
      if (!staged || !carried || !blobs || !results) throw new Error('no directories');
      const json = join(results, 'results.json');
      const unread = join(results, 'unread.json');
      await Promise.all([
        run(staged, 'json', { PLAYWRIGHT_JSON_OUTPUT_NAME: json }),
        run('', 'json', { PLAYWRIGHT_JSON_OUTPUT_NAME: unread }),
        run(carried, 'blob', { PLAYWRIGHT_BLOB_OUTPUT_DIR: blobs }),
      ]);
      expect(Object.keys(imagesIn(staged))).toHaveLength(5);
      expect(imagesIn(carried)).toEqual(imagesIn(staged));
      // Playwright keeps every attachment in memory until the run ends, with an output or without.
      for (const attached of [json, unread].map((path) => readFileSync(path, 'utf8'))) {
        expect(attached).toContain('"_given"');
        expect(attached).not.toContain('_given-image:');
      }
      const merged = temp('merged');
      await merge('images', blobs, merged);
      expect(imagesIn(merged)).toEqual(imagesIn(staged));
    },
  );

  test('a shard writes no report of its own', TIMEOUT, async () => {
    const output = temp('shard');
    await runTests(fixture('loops'), output, '--shard=1/2');
    expect(existsSync(join(output, 'report.json'))).toBe(false);
  });

  test('merging two full runs is refused', TIMEOUT, async () => {
    const blobs = temp('blobs');
    await blob('loops', blobs, 'one.zip');
    await blob('loops', blobs, 'two.zip');
    const output = temp('merged');
    const { code, stderr } = await merge('loops', blobs, output);
    expect([code, existsSync(join(output, 'report.json'))]).toEqual([1, false]);
    expect(stderr).toContain('merge the shards of one run only');
  });
});
