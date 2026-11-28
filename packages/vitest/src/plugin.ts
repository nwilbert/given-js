import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import { type GivenOptions, GivenReporter } from './reporter.ts';

// Under the source condition this module is .ts, after the build .js; the runner sits beside it.
const RUNNER = fileURLToPath(
  new URL(import.meta.url.endsWith('.ts') ? './runner.ts' : './runner.js', import.meta.url),
);

interface ConfigWithTest {
  root?: string;
  test?: { runner?: string; reporters?: unknown };
}

/** Installs Given.js's runner and reporter: `plugins: [given({ output: 'reports/given' })]`. */
export function given(options: GivenOptions = {}): Plugin {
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
      const reporters = test.reporters === undefined ? ['default'] : [test.reporters].flat();
      test.reporters = [...reporters, new GivenReporter(options)];
    },
  };
}
