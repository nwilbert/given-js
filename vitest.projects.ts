// The self-report's split of Given.js's own tests into Vitest projects, which every root config
// shares: the narrated tests run under Given.js, and the tests of its worker state without it.
import { fileURLToPath } from 'node:url';
import type { GivenOptions } from '@given-js/vitest/reporter';
import type { Plugin, TestProjectInlineConfiguration, ViteUserConfig } from 'vitest/config';

// The tests that drive the worker's recorder, rows or settings themselves, as Core's do and
// scenario()'s own. Given.js's runner keeps that state on the worker's global object, so under it
// they would record into the test that runs them.
export const WORKER_STATE_TESTS = [
  'packages/core/test/cases.test.ts',
  'packages/core/test/given-errors.test.ts',
  'packages/core/test/images.test.ts',
  'packages/core/test/printer.test.ts',
  'packages/core/test/recorder.test.ts',
  'packages/core/test/shared-steps.test.ts',
  'packages/core/test/step-sites.test.ts',
  'packages/core/test/source.test.ts',
  'packages/core/test/staging.test.ts',
  'packages/core/test/steps.test.ts',
  'packages/playwright/test/fixture.test.ts',
  'packages/vitest/test/hand-over.test.ts',
  'packages/vitest/test/scenario.test.ts',
];

const output = process.env.GIVEN_SELF_REPORT;

/**
 * The plugin's options (pnpm self-report sets the variable). Not GIVEN_OUTPUT, which the Vitest
 * runs the adapter's tests start would inherit.
 */
export const SELF_REPORT: GivenOptions = {
  title: 'Given.js Self-Report',
  glossary: {
    file: 'GLOSSARY.md',
    format: 'table',
    generate: 'glossary.generated.ts',
    handle: 'gj',
  },
  // The self-report runs the narration lint, as pytest-given's self-report session does.
  ...(output ? { output, lint: { enabled: true } } : {}),
};

/** The narrated project, `include` less the worker-state tests, and a project of those it holds. */
export function projects(
  include: string[],
  exclude: string[],
  plugins: Plugin[],
): TestProjectInlineConfiguration[] {
  const plain = WORKER_STATE_TESTS.filter((file) => include.some((glob) => covers(glob, file)));
  return [
    {
      extends: true,
      plugins,
      test: { name: 'narrated', include, exclude: [...exclude, ...WORKER_STATE_TESTS] },
    },
    ...(plain.length > 0
      ? [{ extends: true, test: { name: 'worker-state', include: plain, exclude } }]
      : []),
  ];
}

/**
 * A package's coverage gate, over its own tests alone. The plugin and the narration run from the
 * build, outside what is measured.
 */
export function coverageGate(name: string, plugins: Plugin[]): ViteUserConfig {
  return {
    plugins: [narrationFromDist()],
    resolve: { conditions: ['@given-js/source'] },
    ssr: { resolve: { conditions: ['@given-js/source'] } },
    test: {
      projects: projects(
        [`packages/${name}/test/**/*.test.ts`],
        ['**/node_modules/**', `packages/${name}/test/fixtures/**`],
        plugins,
      ),
      coverage: {
        enabled: true,
        provider: 'v8',
        include: [`packages/${name}/src/**/*.ts`],
        // An adapter's `given` bin is one line, which the packed test runs; its tests call Core's command.
        exclude: [`packages/${name}/src/bin.ts`],
        reporter: ['text-summary', 'html'],
        reportsDirectory: `coverage/${name}`,
        // pytest-given's --fail-under 100 counts lines. Branches are not gated, as it gates none:
        // many a missed one is the `?? ''` that noUncheckedIndexedAccess demands where no index
        // can miss, and some arms run only from dist/.
        thresholds: { statements: 100, functions: 100, lines: 100 },
      },
    },
  };
}

/**
 * Coverage measures what the tests reach in the packages' sources. Narration and Given.js's own
 * runner and reporter there come from `dist/`: a `@given-js/*` import from anywhere but those
 * sources resolves to the build, and the sources' own to the sources.
 */
export function narrationFromDist(): Plugin {
  return {
    name: 'narration-from-dist',
    enforce: 'pre',
    resolveId(source, importer) {
      const [, name, subpath] = /^@given-js\/([^/]+)(\/.+)?$/.exec(source) ?? [];
      if (name === undefined || importer === undefined) return null;
      if (/[\\/]packages[\\/][^\\/]+[\\/]src[\\/]/.test(importer)) return null;
      return fileURLToPath(new URL(`packages/${name}/dist${subpath ?? '/index'}.js`, ROOT));
    },
  };
}

const ROOT = new URL('./', import.meta.url);

function covers(glob: string, file: string): boolean {
  return file.startsWith(glob.slice(0, glob.indexOf('*')));
}
