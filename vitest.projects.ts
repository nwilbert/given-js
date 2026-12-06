// The self-report's split of Given.js's own tests into Vitest projects, which every root config
// shares: the narrated tests run under Given.js, and the tests of its worker state without it.
import { fileURLToPath } from 'node:url';
import type { GivenOptions } from '@given-js/vitest/reporter';
import type { Plugin, TestProjectInlineConfiguration } from 'vitest/config';

// The tests that drive the worker's recorder, rows or settings themselves, as Core's do and
// scenario()'s own. Given.js's runner keeps that state on the worker's global object, so under it
// they would record into the test that runs them.
export const WORKER_STATE_TESTS = [
  'packages/core/test/cases.test.ts',
  'packages/core/test/given-errors.test.ts',
  'packages/core/test/printer.test.ts',
  'packages/core/test/recorder.test.ts',
  'packages/core/test/shared-steps.test.ts',
  'packages/core/test/source.test.ts',
  'packages/core/test/steps.test.ts',
  'packages/vitest/test/scenario.test.ts',
];

const { GIVEN_SELF_REPORT: output, GIVEN_SELF_REPORT_FORMATS: formats } = process.env;

/**
 * The plugin's options (pnpm self-report sets the two variables). Not GIVEN_OUTPUT and
 * GIVEN_FORMATS, which the Vitest runs the adapter's tests start would inherit.
 */
export const SELF_REPORT: GivenOptions = {
  title: 'Given.js Self-Report',
  glossary: {
    file: 'GLOSSARY.md',
    format: 'table',
    generate: 'glossary.generated.ts',
    handle: 'Gj',
  },
  ...(output ? { output } : {}),
  ...(formats ? { formats: formats.split(',') as NonNullable<GivenOptions['formats']> } : {}),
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
