import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  checkGlossary,
  collectMetadata,
  findProjectRoot,
  forgetFiles,
  GivenError,
  type GlossaryOption,
  isCodeGlossary,
  loadGlossary,
  prefixed,
  publishReport,
  type ReportOptions,
  requestedFormats,
  requestedOutput,
  resolvedGlossary,
  syncGlossaryModule,
} from '@given-js/core';
import type { FullConfig, Reporter, Suite, TestError } from '@playwright/test/reporter';
import { refusalOf, refusalsIn, scenarioResults } from './results.ts';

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
  private run: { config: FullConfig; suite: Suite } | undefined;

  constructor(options: GivenOptions & PlaywrightOptions = {}) {
    checkGlossary(options.glossary);
    this.options = options;
    this.configDir = options.configDir ?? process.cwd();
    this.merging = options._mode === 'merge';
    this.glossary = resolvedGlossary(options.glossary, this.configDir);
    // Playwright builds its reporters before it loads the test files, which import the module.
    const { glossary } = options;
    if (glossary && !isCodeGlossary(glossary) && glossary.generate) {
      syncGlossaryModule(
        glossary,
        this.configDir,
        '@given-js/playwright',
        'write',
        'the reporter rewrites it as a run starts',
      );
    }
  }

  /** So that Playwright keeps printing the run, where no other reporter does. */
  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.run = { config, suite };
  }

  onError(error: TestError): void {
    const refusal = refusalOf(error);
    if (refusal !== null) this.loadRefusals.push(refusal);
  }

  async onEnd(): Promise<{ status: 'failed' } | undefined> {
    // UI mode loads edited test files again in this process.
    forgetFiles();
    const root = findProjectRoot(this.configDir);
    const suite = this.run?.suite;
    const refusals = [...this.loadRefusals, ...(suite ? refusalsIn(suite, root) : [])];
    if (refusals.length > 0) return this.refuse(refusals);
    // `--list` runs nothing, and --merge-reports builds the report from every shard's blob.
    if (!this.run || !suite || this.run.config.shard) return undefined;
    if (suite.allTests().every((test) => test.results.length === 0)) return undefined;
    try {
      await this.publish(suite, root, this.run.config.version);
    } catch (error) {
      if (!(error instanceof GivenError)) throw error;
      return this.refuse([error.message]);
    }
    return undefined;
  }

  /** A report known to be false is never written, and the run fails. */
  private refuse(refusals: string[]): { status: 'failed' } {
    for (const refusal of refusals) print(refusal);
    // merge-reports ignores the status a reporter returns, and fails only when one throws.
    if (this.merging) throw new GivenError('no report was written.');
    return { status: 'failed' };
  }

  private async publish(suite: Suite, root: string, version: string): Promise<void> {
    const results = scenarioResults(suite, root);
    const output = requestedOutput(this.options.output);
    await publishReport(
      results,
      {
        ...collectMetadata(
          root,
          results.map((result) => result.file),
          {
            runner: { name: '@playwright/test', version },
            recorder: { name: '@given-js/playwright', version: VERSION },
          },
        ),
        root,
        separator: ' › ',
        // Node.js loads the module as TypeScript or JavaScript alike.
        glossary: await loadGlossary(
          this.glossary,
          root,
          (path) => import(pathToFileURL(path).href) as Promise<Record<string, unknown>>,
        ),
        title: this.options.title ?? null,
        reportUrl: this.options.reportUrl ?? null,
        internalPaths: [SOURCE_DIR],
      },
      {
        dir: output === null ? null : resolve(this.configDir, output),
        formats: requestedFormats(this.options.formats),
      },
      print,
    );
  }
}

function print(message: string): void {
  process.stderr.write(`${prefixed(message)}\n`);
}
