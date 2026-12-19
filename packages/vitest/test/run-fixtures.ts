import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import type { Reporter, TestModule, TestSpecification } from 'vitest/node';
import { BaseSequencer, startVitest } from 'vitest/node';
import { nestedCoverage } from './nested-coverage.ts';

const conditions = ['@given-js/source'];

export const runner = fileURLToPath(new URL('../src/runner.ts', import.meta.url));

/** Runs fixture files in a Vitest of their own and returns its test modules. */
export async function runFixtures(
  dir: string,
  include: string[],
  options: {
    runner?: string;
    reporters?: Reporter[];
    plugins?: Plugin[];
    /** Every file in one worker, one after the other in the order of their names. */
    isolate?: false;
    bail?: number;
    maxConcurrency?: number;
  } = {},
): Promise<TestModule[]> {
  const root = fileURLToPath(new URL(`fixtures/${dir}/`, import.meta.url));
  const vitest = await startVitest(
    [],
    {
      watch: false,
      // CI=true turns .only into an error by default, and a fixture uses it.
      allowOnly: true,
      config: false,
      root,
      include,
      reporters: options.reporters ?? [],
      ...nestedCoverage(),
      ...(options.bail ? { bail: options.bail } : {}),
      ...(options.maxConcurrency ? { maxConcurrency: options.maxConcurrency } : {}),
      ...(options.runner ? { runner: options.runner } : {}),
      ...(options.isolate === false
        ? { isolate: false, maxWorkers: 1, sequence: { sequencer: ByName } }
        : {}),
    },
    { plugins: options.plugins ?? [], resolve: { conditions }, ssr: { resolve: { conditions } } },
  );
  const modules = vitest.state.getTestModules();
  const unhandled = vitest.state.getUnhandledErrors();
  await vitest.close();
  if (unhandled.length > 0) throw unhandled[0] as Error;
  return modules;
}

/**
 * `start` run once per list of fixture files, however many tests ask for it: a scenario's `When`
 * awaits the run it narrates, and the plain tests beside it read the same one.
 */
export function sharedRuns<T>(
  start: (files: string[]) => Promise<T>,
): (files: string[]) => Promise<T> {
  const runs = new Map<string, Promise<T>>();
  return (files) => {
    const key = files.join('\n');
    const run = runs.get(key) ?? start(files);
    runs.set(key, run);
    return run;
  };
}

export function moduleErrors(modules: TestModule[], file: string): string[] {
  const module = modules.find((m) => m.moduleId.replaceAll('\\', '/').endsWith(file));
  return (module?.errors() ?? []).map((e) => e.message);
}

class ByName extends BaseSequencer {
  override sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return Promise.resolve(files.toSorted((a, b) => a.moduleId.localeCompare(b.moduleId)));
  }
}
