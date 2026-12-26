import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  checkGlossary,
  checkLint,
  findProjectRoot,
  forgetFiles,
  GivenError,
  type GlossaryOption,
  generatesModule,
  type LintFinding,
  lintEnabled,
  lintSummary,
  loadGlossary,
  prefixed,
  publishReport,
  type ReportOptions,
  requestedOutput,
  resolvedGlossary,
  setWorkerEnv,
  syncGlossaryModule,
} from '@given-js/core/adapter';
import type { FullConfig, Reporter, Suite, TestError } from '@playwright/test/reporter';
import { RunImages } from './images.ts';
import { SEPARATOR } from './recording.ts';
import { refusalOf, refusalsIn } from './refusals.ts';
import { scenarioResults } from './results.ts';

/** The reporter's options; paths are relative to the Playwright config. */
export type GivenOptions = ReportOptions;

/** What Playwright adds to a configured reporter's options; only `configDir` is documented. */
interface PlaywrightOptions {
  configDir?: string;
  _mode?: 'test' | 'list' | 'merge';
}

// The adapter's own sources (src/ or dist/), whose frames a reader never needs.
const SOURCE_DIR = fileURLToPath(new URL('.', import.meta.url));
const VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

/** Turns every scenario's last attempt into a report scenario and writes the report. */
export default class GivenReporter implements Reporter {
  private readonly options: GivenOptions;
  private readonly configDir: string;
  private readonly merging: boolean;
  private readonly glossary: GlossaryOption | undefined;
  private readonly loadRefusals: string[] = [];
  private readonly images = new RunImages();
  private run: { config: FullConfig; suite: Suite } | undefined;

  constructor(options: GivenOptions & PlaywrightOptions = {}) {
    checkGlossary(options.glossary);
    checkLint(options.lint, SEPARATOR);
    this.options = options;
    this.configDir = options.configDir ?? process.cwd();
    this.merging = options._mode === 'merge';
    this.glossary = resolvedGlossary(options.glossary, this.configDir);
    // Playwright starts its workers after it builds its reporters, and they inherit the environment.
    setWorkerEnv({ locale: options.locale, sites: lintEnabled(options.lint) });
    // Playwright builds its reporters before it loads the test files, which import the module.
    const { glossary } = options;
    if (generatesModule(glossary)) {
      syncGlossaryModule(glossary, this.configDir, '@given-js/playwright', 'write');
    }
  }

  /** So that Playwright keeps printing the run, where no other reporter does. */
  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.run = { config, suite };
    this.images.start(config, requestedOutput(this.options.output));
    // The test files are loaded, and their titles read.
    forgetFiles();
  }

  onError(error: TestError): void {
    const refusal = refusalOf(error);
    if (refusal !== null) this.loadRefusals.push(refusal);
  }

  async onEnd(): Promise<{ status: 'failed' } | undefined> {
    try {
      return await this.end();
    } finally {
      this.images.end();
    }
  }

  private async end(): Promise<{ status: 'failed' } | undefined> {
    // UI mode loads a test file again in this process, also after one that failed to load.
    forgetFiles();
    const root = findProjectRoot(this.configDir);
    const { run } = this;
    const refusals = [...this.loadRefusals, ...(run ? refusalsIn(run.suite, root) : [])];
    if (refusals.length > 0) return this.refuse(refusals);
    // `--list` runs nothing, and --merge-reports builds the report from every shard's blob.
    if (!run || run.config.shard) return undefined;
    if (run.suite.allTests().every((test) => test.results.length === 0)) return undefined;
    let lint: LintFinding[] | null;
    try {
      lint = await this.publish(run.suite, root, run.config.version);
    } catch (error) {
      if (!(error instanceof GivenError)) throw error;
      return this.refuse([error.message]);
    }
    if (!lint) return undefined;
    const summary = lintSummary(lint);
    print(summary.title);
    for (const row of summary.rows) process.stderr.write(`${row}\n`);
    // After the report is written, as pytest-given's --given-lint fails the run.
    return summary.errors > 0 ? this.fail('the narration lint found errors.') : undefined;
  }

  /** A report known to be false is never written, and the run fails. */
  private refuse(refusals: string[]): { status: 'failed' } {
    for (const refusal of refusals) print(refusal);
    return this.fail('no report was written.');
  }

  /** merge-reports ignores the status a reporter returns, and fails only when one throws. */
  private fail(message: string): { status: 'failed' } {
    if (this.merging) throw new GivenError(message);
    return { status: 'failed' };
  }

  private async publish(
    suite: Suite,
    root: string,
    version: string,
  ): Promise<LintFinding[] | null> {
    const results = scenarioResults(suite, root, print);
    // The sources read to find the fixtures each scenario uses, which a UI mode run would keep.
    forgetFiles();
    const output = requestedOutput(this.options.output);
    const { lint } = await publishReport(
      results,
      {
        root,
        testFiles: results.map((result) => result.file),
        runner: { name: '@playwright/test', version },
        recorder: { name: '@given-js/playwright', version: VERSION },
        separator: SEPARATOR,
        phraseTokens: false,
        internalPaths: [SOURCE_DIR],
        images: this.images.source(suite.allTests()),
        // Node.js loads the module as TypeScript or JavaScript alike.
        glossary: await loadGlossary(
          this.glossary,
          root,
          (path) => import(pathToFileURL(path).href) as Promise<Record<string, unknown>>,
        ),
      },
      this.options,
      output === null ? null : resolve(this.configDir, output),
      print,
    );
    return lint;
  }
}

function print(message: string): void {
  process.stderr.write(`${prefixed(message)}\n`);
}
