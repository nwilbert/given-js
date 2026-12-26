import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkGlossary,
  checkLint,
  comparePaths,
  findProjectRoot,
  GivenError,
  type GlossaryOption,
  isCodeGlossary,
  lintSummary,
  loadGlossary,
  posix,
  prefixed,
  publishReport,
  readWorkerGlossary,
  type ReportOptions,
  requestedOutput,
  resolvedGlossary,
  type WorkerGlossary,
} from '@given-js/core/adapter';
import type { Reporter, TestModule, Vitest } from 'vitest/node';
import { RunImages } from './images.ts';
import { GLOSSARY_KEY, IMAGES_KEY, type Provide } from './meta.ts';
import { recordingProjects, reportDir } from './projects.ts';
import { refusalsIn, scenarioResults, SEPARATOR } from './results.ts';

export type GivenOptions = ReportOptions;

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
// The adapter's own sources (src/ or dist/), whose frames a reader never needs.
const SOURCE_DIR = fileURLToPath(new URL('.', import.meta.url));
const VERSION = (
  JSON.parse(readFileSync(resolve(PACKAGE_DIR, 'package.json'), 'utf8')) as { version: string }
).version;

/** Turns every scenario's last attempt into a report scenario and writes the report. */
export class GivenReporter implements Reporter {
  /** The path of the report written by the last run, if any. */
  written: string | null = null;
  private readonly options: GivenOptions;
  private vitest: Vitest | undefined;
  private glossaryOption: GlossaryOption | undefined;
  /** This run's Markdown glossary, as the workers check against it and the report shows it. */
  private markdownGlossary: WorkerGlossary | null = null;
  private readonly images = new RunImages();

  constructor(options: GivenOptions = {}) {
    checkGlossary(options.glossary);
    checkLint(options.lint, SEPARATOR);
    this.options = options;
  }

  onInit(vitest: Vitest): void {
    this.vitest = vitest;
    this.glossaryOption = resolvedGlossary(this.options.glossary, vitest.config.root);
  }

  // Before any worker starts, on every run a watch rerun included: one read instead of one in each
  // worker, and a Markdown parser no worker loads.
  onTestRunStart(): void {
    const vitest = this.vitest;
    if (!vitest) return;
    const options = this.glossaryOption;
    // A code glossary's handles are its terms; a hand-written term() it lacks fails the run here
    // at the end instead of in the step.
    this.markdownGlossary =
      options && !isCodeGlossary(options)
        ? readWorkerGlossary(options, projectRoot(vitest.config))
        : null;
    const images = this.images.start(vitest.config, requestedOutput(this.options.output));
    for (const project of recordingProjects(vitest.projects)) {
      const provide = project.provide.bind(project) as Provide;
      provide(GLOSSARY_KEY, this.markdownGlossary);
      provide(IMAGES_KEY, images);
    }
  }

  async onTestRunEnd(testModules: readonly TestModule[]): Promise<void> {
    this.written = null;
    try {
      await this.report(testModules);
    } finally {
      this.images.end();
    }
  }

  private async report(testModules: readonly TestModule[]): Promise<void> {
    const markdownGlossary = this.markdownGlossary;
    this.markdownGlossary = null;
    const vitest = this.vitest;
    if (!vitest) return;
    const [project] = recordingProjects(vitest.projects);
    if (!project) return;
    // --merge-reports reads every blob it is given, and files of a project not selected land in
    // another project, never in this one.
    const modules = testModules
      .filter((module) => module.project === project)
      // Vitest starts the slowest files first, by the durations it cached, and finishes them in
      // any order: by path, the report reads the same from run to run.
      .sort((a, b) => comparePaths(a.moduleId, b.moduleId));
    const config = vitest.config;
    const root = projectRoot(config);
    // Whether or not a report is to be written, so that a test.fails that swallowed one still fails.
    const refusals = refusalsIn(modules, root);
    if (refusals.length > 0) {
      for (const refusal of refusals) vitest.logger.error(prefixed(refusal));
      process.exitCode = 1;
      return;
    }
    const output = requestedOutput(this.options.output);
    // A shard holds some files only: --merge-reports builds the report from every shard's blob.
    if (config.shard) return;
    if (modules.length === 0 && testModules.length > 0) {
      if (output !== null) {
        vitest.logger.warn(
          prefixed(`no test file ran in the project ${project.name}, so no report is written.`),
        );
      }
      return;
    }
    const warn = (message: string) => {
      vitest.logger.warn(prefixed(message));
    };
    try {
      const glossary = await loadGlossary(
        this.glossaryOption,
        root,
        // In the main process, through Vite, as test files load it; watch mode reloads it on change.
        (path) => vitest.import(posix(path)),
        markdownGlossary,
      );
      const { path, lint } = await publishReport(
        scenarioResults(modules),
        {
          root,
          testFiles: modules.map((m) => m.moduleId),
          runner: { name: 'vitest', version: vitest.version },
          recorder: { name: '@given-js/vitest', version: VERSION },
          separator: SEPARATOR,
          phraseTokens: true,
          internalPaths: [SOURCE_DIR],
          images: this.images.source(modules),
          glossary,
        },
        this.options,
        output === null ? null : resolve(config.root, output, reportDir(config, project.name)),
        warn,
      );
      this.written = path;
      if (lint) {
        const summary = lintSummary(lint);
        vitest.logger.log(prefixed(summary.title));
        for (const row of summary.rows) vitest.logger.log(row);
        // After the report is written, as pytest-given's --given-lint fails the run.
        if (summary.errors > 0) process.exitCode = 1;
      }
    } catch (error) {
      if (!(error instanceof GivenError)) throw error;
      // A report the recorder knows to be false is never written, and the run fails.
      vitest.logger.error(prefixed(error.message));
      process.exitCode = 1;
    }
  }
}

/** Where the report's paths are relative to: the package the Vitest config belongs to. */
function projectRoot(config: Vitest['config']): string {
  return findProjectRoot(config.config ? dirname(config.config) : config.root);
}
