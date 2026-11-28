import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { renderCommand, renderFormats } from '../src/report/render.ts';

const fake = fileURLToPath(new URL('fixtures/render/fake-report.mjs', import.meta.url));

function reportJson(): string {
  const path = join(mkdtempSync(join(tmpdir(), 'given-render-')), 'report.json');
  writeFileSync(path, '{}');
  return path;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('renderFormats', () => {
  test('renders each format beside the JSON', () => {
    const json = reportJson();
    const { warnings } = renderFormats(json, ['md', 'html'], [process.execPath, fake]);
    expect(warnings).toEqual([]);
    const md = join(json, '..', 'report.md');
    expect(readFileSync(md, 'utf8')).toBe(`${json} --format md -o ${md}`);
    expect(readFileSync(join(json, '..', 'report.html'), 'utf8')).toContain('--format html');
  });

  test('a missing command is a warning with the manual command', () => {
    const json = reportJson();
    const { warnings } = renderFormats(json, ['md'], ['given-js-no-such-command']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`pytest-given report ${json} --format md`);
  });
});

describe('renderCommand', () => {
  test('defaults to uvx pytest-given report', () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', '');
    expect(renderCommand()).toEqual(['uvx', 'pytest-given', 'report']);
  });

  test('takes GIVEN_REPORT_COMMAND split on spaces', () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', 'uv run pytest-given report');
    expect(renderCommand()).toEqual(['uv', 'run', 'pytest-given', 'report']);
  });
});
