import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

export type ReportFormat = 'html' | 'md';

// The release CI renders the examples with (scripts/render-examples.js), so users get the tested
// one. Renovate's custom manager keeps both pins current.
export const PYTEST_GIVEN_VERSION = '0.7.1';
// pytest-given's own dependencies, which it pins by range only, as uploaded before this time, so a
// release published since cannot reach a user's run. Moved by hand, in both files.
export const PYTEST_GIVEN_DEPENDENCIES_BEFORE = '2026-12-06T00:00:00Z';
const DEFAULT_COMMAND = [
  'uvx',
  '--exclude-newer',
  PYTEST_GIVEN_DEPENDENCIES_BEFORE,
  // pytest-given itself is pinned by version, which Renovate bumps without moving the date.
  '--exclude-newer-package',
  'pytest-given=false',
  `pytest-given==${PYTEST_GIVEN_VERSION}`,
  'report',
];

/**
 * The command that renders a report: `GIVEN_REPORT_COMMAND`, split on spaces outside quotes, or
 * uvx's. A backslash is no escape, so a quoted Windows path stays as written.
 */
export function renderCommand(): string[] {
  const configured = process.env.GIVEN_REPORT_COMMAND?.trim();
  if (!configured) return DEFAULT_COMMAND;
  return [...configured.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    ([, double, single, bare]) => double ?? single ?? bare ?? '',
  );
}

/**
 * Renders each format beside the JSON, the formats at once and without blocking the main
 * process; a failure is a warning with the manual command.
 */
export async function renderFormats(
  json: string,
  formats: ReportFormat[],
  command: string[],
): Promise<string[]> {
  const [executable, ...leading] = command;
  const warnings = await Promise.all(
    // Two renders of one format would write the same file at once.
    [...new Set(formats)].map(async (format) => {
      const output = join(dirname(json), `report.${format}`);
      const args = [json, '--format', format, '-o', output];
      const failure = executable
        ? await failureOf(executable, [...leading, ...args])
        : { reason: 'no command', unstarted: false };
      if (failure === null) return null;
      const hint = failure.unstarted && process.platform === 'win32' ? `${WINDOWS_HINT} ` : '';
      return `Given.js: could not render the ${format} report (${failure.reason}). ${hint}Render it yourself: pytest-given report ${args.join(' ')}`;
    }),
  );
  return warnings.filter((warning) => warning !== null);
}

/** `formats` from the option, else `GIVEN_FORMATS` (comma-separated). */
export function requestedFormats(option: ReportFormat[] | undefined): ReportFormat[] {
  if (option) return option;
  return (process.env.GIVEN_FORMATS ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter((f): f is ReportFormat => f === 'html' || f === 'md');
}

// Node starts no .cmd or .bat file without a shell: spawning npx fails with ENOENT, npx.cmd with EINVAL.
const WINDOWS_HINT =
  'On Windows, a .cmd launcher such as npx runs through cmd: GIVEN_REPORT_COMMAND="cmd /c npx pytest-given report".';

interface Failure {
  reason: string;
  /** The command never started, such as one not on the PATH. */
  unstarted: boolean;
}

/** Why the command failed, or null once it exits with 0. */
async function failureOf(executable: string, args: string[]): Promise<Failure | null> {
  try {
    await promisify(execFile)(executable, args, { encoding: 'utf8' });
    return null;
  } catch (error) {
    const { code, stderr } = error as { code?: unknown; stderr?: string };
    // Not started at all, or killed by a signal.
    if (typeof code !== 'number') {
      return {
        reason: (error as Error).message,
        unstarted: code === 'ENOENT' || code === 'EINVAL',
      };
    }
    const written = stderr?.trim() ?? '';
    return { reason: written.length > 0 ? written : `exit code ${String(code)}`, unstarted: false };
  }
}
