import type { ScenarioResult } from '../capture.ts';
import type { GlossaryOption } from '../glossary/option.ts';
import { type BuildContext, buildReport } from './build.ts';
import { collectMetadata, type NamedVersion } from './metadata.ts';
import { pytestGivenCommand } from './pytest-given.ts';
import { renderFormats, type ReportFormat, requestedFormats } from './render.ts';
import { writeReport } from './write.ts';

/** The options every adapter takes; each adds its own. */
export interface ReportOptions {
  /** The locale `fmt`'s Intl options use in the workers, `en-US` by default. */
  locale?: string;
  /** The directory to write `report.json` into, which `GIVEN_OUTPUT` sets for one run. Without either, nothing is written. */
  output?: string;
  title?: string;
  reportUrl?: string;
  /** Also render the report as HTML or Markdown through pytest-given, which `GIVEN_FORMATS` sets for one run. */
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
  'root' | 'separator' | 'phraseTokens' | 'internalPaths' | 'glossary'
> {
  /** Absolute paths, whose extensions say which languages the suite is written in. */
  testFiles: string[];
  runner: NamedVersion;
  recorder: NamedVersion;
}

/**
 * Writes the report and its renderings into `dir` and returns its path. Without a `dir` it is built
 * all the same, so that a refusal, which this throws, fails a run that writes nothing.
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
