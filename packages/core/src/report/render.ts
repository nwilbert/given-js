import { type SpawnSyncReturns, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

export type ReportFormat = 'html' | 'md';

// Unpinned until a pytest-given release reads v1 reports; pin it to the tested release then.
const DEFAULT_COMMAND = ['uvx', 'pytest-given', 'report'];

/** The command that renders a report: `GIVEN_REPORT_COMMAND`, split on spaces, or uvx's. */
export function renderCommand(): string[] {
  const configured = process.env.GIVEN_REPORT_COMMAND?.trim();
  return configured ? configured.split(/\s+/) : DEFAULT_COMMAND;
}

/** Renders each format beside the JSON; a failure is a warning with the manual command. */
export function renderFormats(json: string, formats: ReportFormat[], command: string[]): string[] {
  const warnings: string[] = [];
  const [executable, ...leading] = command;
  for (const format of formats) {
    const output = join(dirname(json), `report.${format}`);
    const args = [json, '--format', format, '-o', output];
    const result = executable
      ? spawnSync(executable, [...leading, ...args], { stdio: 'pipe', encoding: 'utf8' })
      : null;
    if (result && !result.error && result.status === 0) continue;
    const reason = result?.error ? result.error.message : failureOf(result);
    warnings.push(
      `Given.js: could not render the ${format} report (${reason}). Render it yourself: pytest-given report ${args.join(' ')}`,
    );
  }
  return warnings;
}

function failureOf(result: SpawnSyncReturns<string> | null): string {
  const stderr = result?.stderr.trim() ?? '';
  return stderr.length > 0 ? stderr : `exit code ${String(result?.status ?? null)}`;
}

/** `formats` from the option, else `GIVEN_FORMATS` (comma-separated). */
export function requestedFormats(option: ReportFormat[] | undefined): ReportFormat[] {
  if (option) return option;
  return (process.env.GIVEN_FORMATS ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter((f): f is ReportFormat => f === 'html' || f === 'md');
}
