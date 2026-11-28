import { fileURLToPath } from 'node:url';
import type { TestModule } from 'vitest/node';
import { startVitest } from 'vitest/node';

const conditions = ['@given-js/source'];

/** Runs fixture files in a Vitest of their own and returns its test modules. */
export async function runFixtures(
  dir: string,
  include: string[],
  options: { runner?: string } = {},
): Promise<TestModule[]> {
  const root = fileURLToPath(new URL(`fixtures/${dir}/`, import.meta.url));
  const vitest = await startVitest(
    [],
    {
      watch: false,
      config: false,
      root,
      include,
      reporters: [],
      ...(options.runner ? { runner: options.runner } : {}),
    },
    { resolve: { conditions }, ssr: { resolve: { conditions } } },
  );
  const modules = vitest.state.getTestModules();
  await vitest.close();
  return modules;
}

export function moduleErrors(modules: TestModule[], file: string): string[] {
  const module = modules.find((m) => m.moduleId.replaceAll('\\', '/').endsWith(file));
  return (module?.errors() ?? []).map((e) => e.message);
}
