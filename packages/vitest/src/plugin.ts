import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import { checkGlossary, isCodeGlossary, resolvedGlossary, syncModule } from './glossary.ts';
import { oneProjectError, recordingProjects } from './projects.ts';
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
  checkGlossary(options.glossary);
  let reporter: GivenReporter | undefined;
  return {
    name: 'given-js',
    // Where `npx given glossary` finds the options in a resolved config.
    api: { options },
    config(config: ConfigWithTest) {
      // Vite processes the runner as it does test files, so the runner's `vitest` is the worker's
      // own copy, not a second one Node loads under another spelling of the path.
      const deps = (((config.test ??= {}).server ??= {}).deps ??= {});
      if (deps.inline !== true) deps.inline = [...(deps.inline ?? []), '@given-js/vitest'];
    },
    // Under Vitest and under plain Vite alike, so a glossary edited while either runs regenerates.
    configureServer(server) {
      const glossary = options.glossary;
      if (isCodeGlossary(glossary) || !glossary?.generate) return;
      const root = server.config.root;
      syncModule(glossary, root, 'write');
      const file = resolve(root, glossary.file);
      // One save can fire several events (Windows does), so an error is logged once until fixed.
      let logged: string | null = null;
      const regenerate = (path: string) => {
        if (resolve(path) !== file) return;
        try {
          syncModule(glossary, root, 'write');
          logged = null;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (message !== logged) server.config.logger.error(message);
          logged = message;
        }
      };
      server.watcher.add(file);
      server.watcher.on('change', regenerate);
      server.watcher.on('add', regenerate);
    },
    // After Vitest resolved each project's config: its root is absolute, and a runner the project
    // configured is resolved as it would be without Given.js. Workers inherit the environment.
    configureVitest({ vitest, project }) {
      // Vitest has dropped the projects --project filtered out.
      const recording = recordingProjects(vitest.projects);
      if (recording.length > 1) throw oneProjectError(recording.map((p) => p.name));
      const config = project.config;
      const base = config.runner && resolve(config.runner) !== RUNNER ? config.runner : undefined;
      config.runner = RUNNER;
      const glossary = resolvedGlossary(options.glossary, config.root);
      setEnv('GIVEN_BASE_RUNNER', base);
      setEnv('GIVEN_LOCALE', options.locale);
      // A code glossary's handles are its terms; a hand-written term() it lacks fails the run in the
      // reporter instead of the step.
      setEnv(
        'GIVEN_GLOSSARY',
        glossary && !isCodeGlossary(glossary) ? JSON.stringify(glossary) : undefined,
      );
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
