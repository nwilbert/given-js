import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  PYTEST_GIVEN_DEPENDENCIES_BEFORE,
  PYTEST_GIVEN_VERSION,
  renderCommand,
  renderFormats,
  requestedFormats,
} from '../src/report/render.ts';

const fake = fileURLToPath(new URL('fixtures/render/fake-report.mjs', import.meta.url));

function reportJson(): string {
  const path = join(mkdtempSync(join(tmpdir(), 'given-render-')), 'report.json');
  writeFileSync(path, '{}');
  return path;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('requestedFormats', () => {
  test('takes the option over GIVEN_FORMATS', () => {
    vi.stubEnv('GIVEN_FORMATS', 'html');
    expect(requestedFormats(['md'])).toEqual(['md']);
  });

  test('reads GIVEN_FORMATS without the option, keeping only known formats', () => {
    vi.stubEnv('GIVEN_FORMATS', ' html, pdf ,md');
    expect(requestedFormats(undefined)).toEqual(['html', 'md']);
  });

  test('is empty without either', () => {
    vi.stubEnv('GIVEN_FORMATS', undefined);
    expect(requestedFormats(undefined)).toEqual([]);
  });
});

describe('renderFormats', () => {
  test('renders each format beside the JSON', async () => {
    const json = reportJson();
    const warnings = await renderFormats(json, ['md', 'html'], [process.execPath, fake]);
    expect(warnings).toEqual([]);
    const md = join(json, '..', 'report.md');
    expect(readFileSync(md, 'utf8')).toBe(`${json} --format md -o ${md}`);
    expect(readFileSync(join(json, '..', 'report.html'), 'utf8')).toContain('--format html');
  });

  test('a missing command is a warning with the manual command', async () => {
    const json = reportJson();
    const warnings = await renderFormats(json, ['md'], ['given-js-no-such-command']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`pytest-given report ${json} --format md`);
  });

  test('a command that cannot start on Windows is a warning that names cmd /c', async () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform');
    const warn = async (on: NodeJS.Platform) => {
      Object.defineProperty(process, 'platform', { value: on });
      try {
        return (await renderFormats(reportJson(), ['md'], ['given-js-no-such-command']))[0];
      } finally {
        if (platform) Object.defineProperty(process, 'platform', platform);
      }
    };
    expect(await warn('win32')).toContain(
      'On Windows, a .cmd launcher such as npx runs through cmd: GIVEN_REPORT_COMMAND="cmd /c npx pytest-given report".',
    );
    expect(await warn('linux')).not.toContain('On Windows');
  });

  test('renders a format listed twice once, so no two renders write one file', async () => {
    const json = reportJson();
    const warnings = await renderFormats(json, ['md', 'md'], ['given-js-no-such-command']);
    expect(warnings).toHaveLength(1);
  });

  test('a failing command is a warning with what it wrote to stderr', async () => {
    const json = reportJson();
    const failing = [process.execPath, '-e', 'console.error("no such schema"); process.exit(2)'];
    const warnings = await renderFormats(json, ['md'], failing);
    expect(warnings).toEqual([
      expect.stringContaining('could not render the md report (no such schema)'),
    ]);
  });
});

describe('renderCommand', () => {
  test('defaults to uvx with the pytest-given and dependencies CI renders the examples with', () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', '');
    expect(renderCommand()).toEqual([
      'uvx',
      '--exclude-newer',
      PYTEST_GIVEN_DEPENDENCIES_BEFORE,
      '--exclude-newer-package',
      'pytest-given=false',
      `pytest-given==${PYTEST_GIVEN_VERSION}`,
      'report',
    ]);
    const script = readFileSync(
      new URL('../../../scripts/pytest-given.ts', import.meta.url),
      'utf8',
    );
    expect(script).toContain(`export const PYTEST_GIVEN_VERSION = '${PYTEST_GIVEN_VERSION}';`);
    expect(script).toContain(
      `const PYTEST_GIVEN_DEPENDENCIES_BEFORE = '${PYTEST_GIVEN_DEPENDENCIES_BEFORE}';`,
    );
  });

  test('takes GIVEN_REPORT_COMMAND split on spaces', () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', 'uv run pytest-given report');
    expect(renderCommand()).toEqual(['uv', 'run', 'pytest-given', 'report']);
  });

  test('keeps a quoted part of GIVEN_REPORT_COMMAND whole, a Windows path with spaces', () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', `"C:\\Program Files\\uv\\uvx.exe" 'pytest-given' report`);
    expect(renderCommand()).toEqual(['C:\\Program Files\\uv\\uvx.exe', 'pytest-given', 'report']);
  });
});
