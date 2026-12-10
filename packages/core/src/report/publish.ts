import type { ScenarioResult } from '../capture.ts';
import type { GlossaryOption } from '../glossary/option.ts';
import { type BuildContext, buildReport } from './build.ts';
import { pytestGivenCommand } from './pytest-given.ts';
import { renderFormats, type ReportFormat } from './render.ts';
import { writeReport } from './write.ts';

/** The options every adapter takes; each adds its own. */
export interface ReportOptions {
  /** The directory to write `report.json` into; `GIVEN_OUTPUT` otherwise. Without one, nothing is written. */
  output?: string;
  title?: string;
  reportUrl?: string;
  /** Also render the report as HTML or Markdown through pytest-given; `GIVEN_FORMATS` otherwise. */
  formats?: ReportFormat[];
  /**
   * The glossary term refs resolve against, relative to the runner's config: a Markdown `file`,
   * with the module of term handles to `generate` from it, or a `module` that declares it in code.
   */
  glossary?: GlossaryOption;
}

/**
 * Builds the report and writes it into `dir`, with its renderings; returns its path, null without a
 * `dir`. It is built either way, as pytest-given builds it, so a refusal, which this throws, fails a
 * run that writes nothing. A report known to be false is never written.
 */
export async function publishReport(
  results: ScenarioResult[],
  context: Omit<BuildContext, 'timestamp'>,
  target: { dir: string | null; formats: ReportFormat[] },
  warn: (message: string) => void,
): Promise<string | null> {
  const { report, warnings } = buildReport(results, {
    ...context,
    timestamp: new Date().toISOString(),
  });
  for (const warning of warnings) warn(warning);
  if (target.dir === null) return null;
  const written = writeReport(report, target.dir);
  for (const warning of await renderFormats(written, target.formats, pytestGivenCommand()))
    warn(warning);
  return written;
}
