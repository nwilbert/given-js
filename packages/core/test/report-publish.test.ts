import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { GivenError, isRefusal, messageOf, prefixed } from '../src/errors.ts';
import { publishReport, type ReportedRun } from '../src/report/publish.ts';
import type { Report } from '../src/schema.ts';
import { cases, root, step, substitution } from './grouping-support.ts';

const results = cases('Paying $euros €', [
  { cells: { euros: '1' }, steps: [step('given', [substitution('1', 'euros')])] },
  { cells: { euros: '2' }, steps: [step('given', [substitution('2', 'euros')])] },
]);
const refused = cases('Paying $cents', [{ cells: { euros: '1' } }]);
const run: ReportedRun = {
  root,
  testFiles: results.map((result) => result.file),
  runner: { name: 'vitest', version: '5.1.2' },
  recorder: { name: '@given-js/vitest', version: '0.0.0' },
  separator: ' > ',
  placeholders: true,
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
    const written = await publishReport(results, run, { title: 'Coffee' }, dir, ignore);
    expect(written).toBe(join(dir, 'report.json'));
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
    expect(await publishReport(results, run, {}, null, ignore)).toBeNull();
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
