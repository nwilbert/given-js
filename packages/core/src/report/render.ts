import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { startFailure, type StartFailure } from './pytest-given.ts';

const FORMATS = ['html', 'md'] as const;
export type ReportFormat = (typeof FORMATS)[number];

/**
 * Renders each format beside the JSON with `command`, which runs pytest-given, the formats at once
 * and without blocking the main process; a failure is a warning with the manual command.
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
      const args = ['report', json, '--format', format, '-o', output];
      const failure = executable
        ? await failureOf(executable, [...leading, ...args])
        : { reason: 'no command', hint: '' };
      if (failure === null) return null;
      const hint = failure.hint && `${failure.hint} `;
      return `could not render the ${format} report (${failure.reason}). ${hint}Render it yourself: npx given ${args.join(' ')}`;
    }),
  );
  return warnings.filter((warning) => warning !== null);
}

/**
 * `GIVEN_FORMATS` (comma-separated), which sets them for one run, else the option's `formats`. An
 * unknown one is a warning, as a rendering that fails is.
 */
export function requestedFormats(
  option: ReportFormat[] | undefined,
  warn: (message: string) => void,
): ReportFormat[] {
  const formats = process.env.GIVEN_FORMATS;
  if (!formats) return option ?? [];
  const named = formats
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  return named.flatMap((name) => {
    const format = FORMATS.find((known) => known === name);
    if (format) return [format];
    warn(
      `GIVEN_FORMATS names the unknown format '${name}', which is not rendered; expected ${FORMATS.join(' or ')}.`,
    );
    return [];
  });
}

/** Why the command failed, or null once it exits with 0. */
async function failureOf(executable: string, args: string[]): Promise<StartFailure | null> {
  try {
    await promisify(execFile)(executable, args, { encoding: 'utf8' });
    return null;
  } catch (error) {
    const unstarted = startFailure(executable, error);
    if (unstarted) return unstarted;
    const { code, stderr, message } = error as Error & { code?: unknown; stderr?: string };
    const written = stderr?.trim() ?? '';
    // Without a code, a signal killed it.
    const exit = typeof code === 'number' ? `exit code ${String(code)}` : message;
    return { reason: written.length > 0 ? written : exit, hint: '' };
  }
}
