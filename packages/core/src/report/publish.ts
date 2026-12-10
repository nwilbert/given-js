import type { ScenarioResult } from '../capture.ts';
import type { GlossaryOption } from '../glossary/option.ts';
import { type BuildContext, buildReport } from './build.ts';
import { collectMetadata, type NamedVersion } from './metadata.ts';
import { pytestGivenCommand } from './pytest-given.ts';
import { renderFormats, type ReportFormat, requestedFormats } from './render.ts';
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

/** What an adapter knows of the run it reports. */
export interface ReportedRun extends Pick<
  BuildContext,
  'root' | 'separator' | 'placeholders' | 'internalPaths' | 'glossary'
> {
  /** Absolute paths, whose extensions say which languages the suite is written in. */
  testFiles: string[];
  runner: NamedVersion;
  recorder: NamedVersion;
}

/**
 * Builds the report and writes it into `dir`, with its renderings; returns its path, null without a
 * `dir`. It is built either way, as pytest-given builds it, so a refusal, which this throws, fails a
 * run that writes nothing. A report known to be false is never written.
 */
export async function publishReport(
  results: ScenarioResult[],
  run: ReportedRun,
  options: ReportOptions,
  dir: string | null,
  warn: (message: string) => void,
): Promise<string | null> {
  const formats = requestedFormats(options.formats);
  const { root, testFiles, runner, recorder, ...names } = run;
  const { report, warnings } = buildReport(results, {
    ...names,
    ...collectMetadata(root, testFiles, { runner, recorder }),
    root,
    timestamp: new Date().toISOString(),
    title: options.title ?? null,
    reportUrl: options.reportUrl ?? null,
  });
  for (const warning of warnings) warn(warning);
  if (dir === null) return null;
  const written = writeReport(report, dir);
  for (const warning of await renderFormats(written, formats, pytestGivenCommand())) warn(warning);
  return written;
}
