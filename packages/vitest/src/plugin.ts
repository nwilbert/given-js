import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import { type GivenOptions, GivenReporter } from './reporter.ts';

// Under the source condition this module is .ts, after the build .js; the runner sits beside it.
const RUNNER = fileURLToPath(
  new URL(import.meta.url.endsWith('.ts') ? './runner.ts' : './runner.js', import.meta.url),
);

interface ConfigWithTest {
  test?: { server?: { deps?: { inline?: (string | RegExp)[] | true } } };
}

/** Installs Given.js's runner and reporter: `plugins: [given({ output: 'reports/given' })]`. */
export function given(options: GivenOptions = {}): Plugin {
  let reporter: GivenReporter | undefined;
  return {
    name: 'given-js',
    config(config: ConfigWithTest) {
      // Vite processes the runner as it does test files, so the runner's `vitest` is the worker's
      // own copy, not a second one Node loads under another spelling of the path.
      const deps = (((config.test ??= {}).server ??= {}).deps ??= {});
      if (deps.inline !== true) deps.inline = [...(deps.inline ?? []), '@given-js/vitest'];
    },
    // After Vitest resolved each project's config: its root is absolute, and a runner the project
    // configured is resolved as it would be without Given.js. Workers inherit the environment.
    configureVitest({ vitest, project }) {
      const config = project.config;
      const base = config.runner && resolve(config.runner) !== RUNNER ? config.runner : undefined;
      config.runner = RUNNER;
      const glossary = options.glossary && {
        ...options.glossary,
        file: resolve(config.root, options.glossary.file),
      };
      setEnv('GIVEN_BASE_RUNNER', base);
      setEnv('GIVEN_LOCALE', options.locale);
      setEnv('GIVEN_GLOSSARY', glossary && JSON.stringify(glossary));
      // After the CLI's options are applied and before Vitest builds its reporters, so a
      // --reporter flag, which replaces the configured ones, keeps Given.js's.
      reporter ??= new GivenReporter(glossary ? { ...options, glossary } : options);
      const reporters = vitest.config.reporters as unknown[];
      if (!reporters.some((r) => r instanceof GivenReporter)) reporters.push(reporter);
    },
  };
}

// Always set or cleared, so one Vitest in a process cannot hand its options to the next.
function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) Reflect.deleteProperty(process.env, name);
  else process.env[name] = value;
}
