import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vitest/config';
import type { Reporter, TestModule } from 'vitest/node';
import { startVitest } from 'vitest/node';

const conditions = ['@given-js/source'];

export const runner = fileURLToPath(new URL('../src/runner.ts', import.meta.url));

/** Runs fixture files in a Vitest of their own and returns its test modules. */
export async function runFixtures(
  dir: string,
  include: string[],
  options: { runner?: string; reporters?: Reporter[]; plugins?: Plugin[] } = {},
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
      ...(options.runner ? { runner: options.runner } : {}),
    },
    { plugins: options.plugins ?? [], resolve: { conditions }, ssr: { resolve: { conditions } } },
  );
  const modules = vitest.state.getTestModules();
  const unhandled = vitest.state.getUnhandledErrors();
  await vitest.close();
  if (unhandled.length > 0) throw unhandled[0] as Error;
  return modules;
}

export function moduleErrors(modules: TestModule[], file: string): string[] {
  const module = modules.find((m) => m.moduleId.replaceAll('\\', '/').endsWith(file));
  return (module?.errors() ?? []).map((e) => e.message);
}
