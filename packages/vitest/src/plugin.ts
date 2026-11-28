import { realpathSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import { type GivenOptions, GivenReporter } from './reporter.ts';

// Under the source condition this module is .ts, after the build .js; the runner sits beside it.
// The real path: under a second spelling of it, such as a Windows 8.3 short name, the runner
// would import a second copy of the Vitest whose TestRunner it extends.
const RUNNER = realpathSync.native(
  fileURLToPath(
    new URL(import.meta.url.endsWith('.ts') ? './runner.ts' : './runner.js', import.meta.url),
  ),
);

interface ConfigWithTest {
  root?: string;
  test?: { runner?: string };
}

/** Installs Given.js's runner and reporter: `plugins: [given({ output: 'reports/given' })]`. */
export function given(options: GivenOptions = {}): Plugin {
  const reporter = new GivenReporter(options);
  return {
    name: 'given-js',
    config(config: ConfigWithTest) {
      const test = (config.test ??= {});
      if (test.runner && test.runner !== RUNNER) {
        const configured = test.runner;
        process.env.GIVEN_BASE_RUNNER =
          configured.startsWith('.') || isAbsolute(configured)
            ? resolve(config.root ?? process.cwd(), configured)
            : configured;
      }
      test.runner = RUNNER;
      if (options.locale) process.env.GIVEN_LOCALE = options.locale;
      if (options.glossary) {
        const file = resolve(config.root ?? process.cwd(), options.glossary.file);
        process.env.GIVEN_GLOSSARY = JSON.stringify({ ...options.glossary, file });
      }
    },
    // After the CLI's options are applied and before Vitest builds its reporters, so a
    // --reporter flag, which replaces the configured ones, keeps Given.js's.
    configureVitest({ vitest }) {
      const reporters = vitest.config.reporters as unknown[];
      if (!reporters.some((r) => r instanceof GivenReporter)) reporters.push(reporter);
    },
  };
}
