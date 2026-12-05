import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

export type ReportFormat = 'html' | 'md';

// Unpinned until a pytest-given release reads v1 reports; pin it to the tested release then.
const DEFAULT_COMMAND = ['uvx', 'pytest-given', 'report'];

/** The command that renders a report: `GIVEN_REPORT_COMMAND`, split on spaces, or uvx's. */
export function renderCommand(): string[] {
  const configured = process.env.GIVEN_REPORT_COMMAND?.trim();
  return configured ? configured.split(/\s+/) : DEFAULT_COMMAND;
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
    formats.map(async (format) => {
      const output = join(dirname(json), `report.${format}`);
      const args = [json, '--format', format, '-o', output];
      const reason = executable ? await failureOf(executable, [...leading, ...args]) : 'no command';
      return reason === null
        ? null
        : `Given.js: could not render the ${format} report (${reason}). Render it yourself: pytest-given report ${args.join(' ')}`;
    }),
  );
  return warnings.filter((warning) => warning !== null);
}

/** Why the command failed, or null once it exits with 0. */
async function failureOf(executable: string, args: string[]): Promise<string | null> {
  try {
    await promisify(execFile)(executable, args, { encoding: 'utf8' });
    return null;
  } catch (error) {
    const { code, stderr } = error as { code?: unknown; stderr?: string };
    // Not started at all, such as a command not on the PATH, or killed by a signal.
    if (typeof code !== 'number') return (error as Error).message;
    const written = stderr?.trim() ?? '';
    return written.length > 0 ? written : `exit code ${String(code)}`;
  }
}

/** `formats` from the option, else `GIVEN_FORMATS` (comma-separated). */
export function requestedFormats(option: ReportFormat[] | undefined): ReportFormat[] {
  if (option) return option;
  return (process.env.GIVEN_FORMATS ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter((f): f is ReportFormat => f === 'html' || f === 'md');
}
