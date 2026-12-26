import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { pytestGivenCommand, runPytestGiven } from '../src/report/pytest-given.ts';
import { renderFormats, type ReportFormat, requestedFormats } from '../src/report/render.ts';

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
  const requested = (option?: ReportFormat[]) => {
    const warnings: string[] = [];
    return { formats: requestedFormats(option, (w) => warnings.push(w)), warnings };
  };

  test('takes GIVEN_FORMATS over the option, for one run', () => {
    vi.stubEnv('GIVEN_FORMATS', 'html');
    expect(requested(['md'])).toEqual({ formats: ['html'], warnings: [] });
  });

  test('takes the option without GIVEN_FORMATS, and with an empty one', () => {
    vi.stubEnv('GIVEN_FORMATS', undefined);
    expect(requested(['md']).formats).toEqual(['md']);
    vi.stubEnv('GIVEN_FORMATS', '');
    expect(requested(['md']).formats).toEqual(['md']);
  });

  test('keeps the known formats of GIVEN_FORMATS, and warns of each other one', () => {
    vi.stubEnv('GIVEN_FORMATS', ' html, pdf ,md,HTML');
    expect(requested()).toEqual({
      formats: ['html', 'md'],
      warnings: [
        "GIVEN_FORMATS names the unknown format 'pdf', which is not rendered; expected html or md.",
        "GIVEN_FORMATS names the unknown format 'HTML', which is not rendered; expected html or md.",
      ],
    });
  });

  test('takes a trailing comma as nothing to warn of', () => {
    vi.stubEnv('GIVEN_FORMATS', 'html,');
    expect(requested()).toEqual({ formats: ['html'], warnings: [] });
  });

  test('is empty without either', () => {
    vi.stubEnv('GIVEN_FORMATS', undefined);
    expect(requested()).toEqual({ formats: [], warnings: [] });
  });
});

describe('renderFormats', () => {
  test('renders each format beside the JSON', async () => {
    const json = reportJson();
    const warnings = await renderFormats(json, ['md', 'html'], [process.execPath, fake]);
    expect(warnings).toEqual([]);
    const md = join(json, '..', 'report.md');
    expect(readFileSync(md, 'utf8')).toBe(`report ${json} --format md -o ${md}`);
    expect(readFileSync(join(json, '..', 'report.html'), 'utf8')).toContain('--format html');
  });

  test('a missing command is a warning with the manual command', async () => {
    const json = reportJson();
    const warnings = await renderFormats(json, ['md'], ['given-js-no-such-command']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`Render it yourself: npx given report ${json} --format md`);
  });

  test('a missing uv is a warning that says to install it', async () => {
    vi.stubEnv('PATH', mkdtempSync(join(tmpdir(), 'given-empty-path-')));
    const [warning] = await renderFormats(reportJson(), ['md'], pytestGivenCommand());
    expect(warning).toContain(
      'could not render the md report (uv is not installed or not on the PATH). ' +
        'Install it (https://docs.astral.sh/uv/getting-started/installation/), or name another command in PYTEST_GIVEN_COMMAND.',
    );
    expect(warning).not.toContain('On Windows');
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
      'On Windows, a .cmd launcher such as npx runs through cmd: PYTEST_GIVEN_COMMAND="cmd /c npx pytest-given".',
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

describe('pytestGivenCommand', () => {
  test('defaults to the pytest-given Core ships the lock of, built from no source', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', '');
    const command = pytestGivenCommand();
    const script = command.at(-1) ?? '';
    expect(command).toEqual(['uv', 'run', '--frozen', '--no-build', '--script', script]);
    const [, pinned] = /"pytest-given==([^"]+)"/.exec(readFileSync(script, 'utf8')) ?? [];
    expect(pinned).toBeDefined();
    expect(readFileSync(`${script}.lock`, 'utf8')).toContain(
      `name = "pytest-given"\nversion = "${String(pinned)}"\n`,
    );
  });

  test('takes PYTEST_GIVEN_COMMAND split on spaces', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', 'uv run pytest-given');
    expect(pytestGivenCommand()).toEqual(['uv', 'run', 'pytest-given']);
  });

  test('keeps a quoted part of PYTEST_GIVEN_COMMAND whole, a Windows path with spaces', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', `"C:\\Program Files\\uv\\uvx.exe" 'pytest-given'`);
    expect(pytestGivenCommand()).toEqual(['C:\\Program Files\\uv\\uvx.exe', 'pytest-given']);
  });
});

describe('runPytestGiven', () => {
  test('hands pytest-given the arguments', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', `"${process.execPath}" "${fake}"`);
    const output = join(mkdtempSync(join(tmpdir(), 'given-run-')), 'delta.txt');
    expect(runPytestGiven(['delta', 'before.json', 'after.json', '-o', output])).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe(`delta before.json after.json -o ${output}`);
  });

  test('returns its exit code', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', `"${process.execPath}" -e "process.exit(3)"`);
    expect(runPytestGiven(['citations', 'check'])).toBe(3);
  });

  test('refuses to go on without uv, saying to install it', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', '');
    vi.stubEnv('PATH', mkdtempSync(join(tmpdir(), 'given-empty-path-')));
    expect(() => runPytestGiven(['report'])).toThrow(
      'could not run pytest-given (uv is not installed or not on the PATH). Install it (https://docs.astral.sh/uv/getting-started/installation/)',
    );
  });

  test('names a command that cannot start', () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', 'given-js-no-such-command');
    expect(() => runPytestGiven(['report'])).toThrow(/given-js-no-such-command ENOENT\)\./);
  });
});
