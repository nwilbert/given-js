import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cases, Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { GivenError, isRefusal, messageOf, prefixed } from '../src/errors.ts';
import { publishReport, type ReportedRun } from '../src/report/publish.ts';
import type { Report } from '../src/schema.ts';
import { cases as captured, root, step, substitution } from './grouping-support.ts';

const results = captured('Paying $euros €', [
  { cells: { euros: '1' }, steps: [step('given', [substitution('1', 'euros')])] },
  { cells: { euros: '2' }, steps: [step('given', [substitution('2', 'euros')])] },
]);
const refused = captured('Paying $cents', [{ cells: { euros: '1' } }]);
const run: ReportedRun = {
  root,
  testFiles: results.map((result) => result.file),
  runner: { name: 'vitest', version: '5.1.2' },
  recorder: { name: '@given-js/vitest', version: '0.0.0' },
  separator: ' > ',
  phraseTokens: true,
  internalPaths: [],
};

function ignore(): void {
  // no warning is expected
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('publishReport', () => {
  test('writes report.json into the directory and returns its path', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'given-publish-')), 'reports');
    const { path } = await publishReport(results, run, { title: 'Coffee' }, dir, ignore);
    expect(path).toBe(join(dir, 'report.json'));
    const report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
    expect(report.metadata).toMatchObject({ title: 'Coffee', report_url: null });
    expect(report.metadata.tools.map((tool) => tool.name)).toEqual([
      'TypeScript',
      'Node.js',
      'vitest',
      '@given-js/vitest',
    ]);
    expect(report.scenarios).toHaveLength(1);
  });

  test('without a directory it writes nothing, and still refuses', async () => {
    expect(await publishReport(results, run, {}, null, ignore)).toEqual({ path: null, lint: null });
    await expect(publishReport(refused, run, {}, null, ignore)).rejects.toThrow(GivenError);
  });

  test('a refused report is never written', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'given-publish-'));
    await expect(publishReport(refused, run, {}, dir, ignore)).rejects.toThrow('names no row key');
    expect(existsSync(join(dir, 'report.json'))).toBe(false);
  });

  test('warns of what the report could not say, and of a failed rendering', async () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', 'no-such-command');
    const dir = mkdtempSync(join(tmpdir(), 'given-publish-'));
    const warnings: string[] = [];
    const untitled = results.map((r) => ({ ...r, meta: { ...r.meta, title: null } }));
    await publishReport(untitled, run, { formats: ['html'] }, dir, (w) => warnings.push(w));
    expect(warnings).toEqual([
      expect.stringContaining('could not be read'),
      expect.stringContaining('could not render the html report'),
    ]);
  });

  test('An unknown format in `GIVEN_FORMATS` is a warning', scenario(), async () => {
    Given`\`GIVEN_FORMATS\` set to pdf`;
    vi.stubEnv('GIVEN_FORMATS', 'pdf');
    const dir = mkdtempSync(join(tmpdir(), 'given-publish-'));
    const warnings: string[] = [];
    When`the ${Gj.Report.l} is published`;
    const { path } = await publishReport(results, run, {}, dir, (w) => warnings.push(w));
    Then`a warning names the format and those it may name`;
    expect(warnings).toEqual([
      "GIVEN_FORMATS names the unknown format 'pdf', which is not rendered; expected html or md.",
    ]);
    Then`the ${Gj.Report.l} is written all the same`;
    expect(path).toBe(join(dir, 'report.json'));
    expect(existsSync(join(dir, 'report.json'))).toBe(true);
  });
});

describe('the narration lint', () => {
  test('The narration lint runs on the report it is published with', scenario(), async () => {
    Given`a ${Gj.Scenario.l} with only a Given ${Gj.Step.l}, and the lint on`;
    const options = { lint: { enabled: true } };
    When`the ${Gj.Report.l} is published`;
    const { lint } = await publishReport(results, run, options, null, ignore);
    Then`it holds the ${Gj['Lint finding'].l} for the missing ${Gj.Phase.l.s}`;
    expect(lint).toEqual([
      {
        rule: 'missing-phase',
        severity: 'warn',
        subject: 'coffee.test.ts > Paying $euros €',
        location: { relpath: 'coffee.test.ts', line: 3 },
        message: 'missing: When, Then',
      },
    ]);
  });

  test.for(
    cases([
      { lintOption: false, GIVEN_LINT: 'true', runs: true },
      { lintOption: true, GIVEN_LINT: 'false', runs: false },
    ]),
  )(
    '`GIVEN_LINT` turns the narration lint on or off for one run, over the option',
    scenario(),
    async ({ lintOption, GIVEN_LINT, runs }) => {
      Given`a ${Gj.Scenario.l} with only a Given ${Gj.Step.l}, and the lint option ${lintOption ? 'on' : 'off'}`;
      const options = lintOption ? { lint: { enabled: true } } : {};
      Given`\`GIVEN_LINT\` set to ${GIVEN_LINT}`;
      vi.stubEnv('GIVEN_LINT', GIVEN_LINT);
      When`the ${Gj.Report.l} is published`;
      const { lint } = await publishReport(results, run, options, null, ignore);
      Then`the ${Gj['Narration lint'].l} ${runs ? 'runs' : 'does not run'}`;
      expect(lint === null).toBe(!runs);
    },
  );

  test('never changes the report it writes', async () => {
    const written = async (lint: boolean) => {
      const dir = mkdtempSync(join(tmpdir(), 'given-publish-'));
      await publishReport(results, run, { lint: { enabled: lint } }, dir, ignore);
      const report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) as Report;
      return { ...report, metadata: { ...report.metadata, timestamp: '' } };
    };
    expect(await written(true)).toEqual(await written(false));
  });

  test('a refusal comes before any lint', async () => {
    const options = { lint: { enabled: true } };
    await expect(publishReport(refused, run, options, null, ignore)).rejects.toThrow(GivenError);
  });
});

test('a bare message names Given.js, and any thrown value has one', () => {
  expect(prefixed('no glossary.')).toBe('Given.js: no glossary.');
  expect(messageOf(new Error('broken'))).toBe('broken');
  expect(messageOf('a string')).toBe('a string');
});

test('a serialized error is a refusal by its name', () => {
  expect(isRefusal({ name: 'GivenError' })).toBe(true);
  expect(isRefusal({ name: 'Error' })).toBe(false);
  expect(isRefusal({})).toBe(false);
});
