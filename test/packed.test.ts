// Tests the packages as published. pnpm packs them, applying publishConfig and files, and a
// project of its own installs the tarballs, so nothing resolves to src/ or to the workspace.
// Run it with `pnpm test:packed`, which builds dist/ first.
import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { publint } from 'publint';
import { formatMessage } from 'publint/utils';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { pnpmCommand } from '../scripts/pnpm.ts';
import { codeBlocks, gettingStarted, projects, reportProblems } from './getting-started.ts';
import {
  examples,
  expectGolden,
  readReport,
  repo,
  runForReport,
  runNode,
  writeJson,
} from './golden.ts';

interface Manifest {
  name: string;
  version: string;
  packageManager?: string;
  peerDependencies?: Record<string, string>;
}

const packages = ['core', 'vitest', 'playwright'] as const;
const vitestVersion = peerVersion('vitest', 'vitest', process.env.GIVEN_PACKED_VITEST);
const playwrightRequested = process.env.GIVEN_PACKED_PLAYWRIGHT;
const playwrightVersion = peerVersion('playwright', '@playwright/test', playwrightRequested);

const root = mkdtempSync(join(tmpdir(), 'given-packed-'));
const project = join(root, 'project');
const playwrightCli = join(project, 'node_modules', '@playwright', 'test', 'cli.js');
// The file names pnpm pack gives the tarballs in root.
const tarballs = Object.fromEntries(
  packages.map((name) => {
    const { version } = readManifest(join(repo, 'packages', name));
    return [name, `given-js-${name}-${version}.tgz`];
  }),
) as Record<(typeof packages)[number], string>;

beforeAll(async () => {
  for (const name of packages) {
    await pnpm(['pack', '--pack-destination', root], join(repo, 'packages', name));
  }
  mkdirSync(project);
  writeJson(join(project, 'package.json'), {
    name: 'given-packed',
    private: true,
    type: 'module',
    packageManager: readManifest(repo).packageManager,
    devDependencies: {
      '@given-js/playwright': `file:../${tarballs.playwright}`,
      '@given-js/vitest': `file:../${tarballs.vitest}`,
      '@playwright/test': playwrightVersion,
      vitest: vitestVersion,
    },
  });
  // The packed adapters depend on @given-js/core at a version npm need not have. Without a
  // lockfile, the install resolves afresh: the workspace's release age holds it back too.
  writeFileSync(
    join(project, 'pnpm-workspace.yaml'),
    `${releaseAge()}\noverrides:\n  '@given-js/core': 'file:../${tarballs.core}'\n`,
  );
  // pnpm defaults to a frozen lockfile in CI, and this project has none.
  await pnpm(['install', '--no-frozen-lockfile'], project);
  if (playwrightRequested !== undefined) {
    // Each Playwright version runs a browser build of its own.
    await pnpm(['exec', 'playwright', 'install', '--only-shell', 'chromium'], project);
  }
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

describe.for(packages)('the packed %s package', (name) => {
  test('passes publint', async () => {
    const tarball = new Uint8Array(readFileSync(join(root, tarballs[name]))).buffer;
    const { messages, pkg } = await publint({ pack: { tarball }, strict: true });
    expect(messages.map((message) => formatMessage(message, pkg, { color: false }))).toEqual([]);
  });

  test('resolves to types and code in Node and bundlers', async () => {
    // esm-only skips the CommonJS resolutions, which an ESM-only package cannot serve.
    const tarball = join(root, tarballs[name]);
    await pnpm(['exec', 'attw', tarball, '--profile', 'esm-only', '--format', 'ascii'], repo);
  });
});

test.for(packages)('the packed %s package ships the sources its source maps name', (name) => {
  const dist = join(installed(name), 'dist');
  const maps = readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.map'))
    .map((file) => join(dist, file));
  expect(maps).not.toEqual([]);
  const missing = maps.flatMap((map) => {
    const { sources } = JSON.parse(readFileSync(map, 'utf8')) as { sources: string[] };
    return sources.map((source) => join(dirname(map), source)).filter((file) => !existsSync(file));
  });
  expect(missing).toEqual([]);
});

describe.for(examples.vitest)('the %s example against the packed packages', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    copyExample(name);
    const report = await runForReport(project, [
      join(project, 'node_modules', 'vitest', 'vitest.mjs'),
      'run',
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      '--reporter=dot',
      '--config',
      join(name, config),
    ]);
    expectGolden(name, report);
  });
});

describe.for(examples.playwright)(
  'the %s example against the packed packages',
  ([name, config]) => {
    test('writes the committed report', { timeout: 120_000 }, async () => {
      copyExample(name);
      const report = await runForReport(project, [
        playwrightCli,
        'test',
        '--config',
        join(name, config),
      ]);
      expectGolden(name, report);
    });
  },
);

describe('the getting-started projects', () => {
  test.for(
    Object.entries(projects).flatMap(([adapter, { page, files }]) =>
      files.map((file) => [adapter, file, page] as const),
    ),
  )('%s/%s is the code %s shows', ([adapter, file, page]) => {
    expect(codeBlocks(page)).toContain(readFileSync(join(gettingStarted, adapter, file), 'utf8'));
  });

  // Each writes its report where its config says, as the docs' page has it.
  test('the Vitest one passes against the packed packages', { timeout: 120_000 }, async () => {
    const dir = copyGettingStarted('vitest');
    const vitest = join(project, 'node_modules', 'vitest', 'vitest.mjs');
    expect(await runNode(dir, [vitest, 'run'], {})).toMatchObject({ code: 0 });
    expect(reportProblems('vitest', readReport(join(dir, 'reports', 'given')))).toEqual([]);
  });

  test('the Playwright one passes against the packed packages', { timeout: 120_000 }, async () => {
    const dir = copyGettingStarted('playwright');
    expect(await runNode(dir, [playwrightCli, 'test'], {})).toMatchObject({ code: 0 });
    expect(reportProblems('playwright', readReport(join(dir, 'reports', 'given')))).toEqual([]);
  });
});

// Playwright compiles a suite without "type": "module" to CommonJS, which requires our ES modules.
test('a CommonJS Playwright suite reports a loop', { timeout: 120_000 }, async () => {
  const suite = join(project, 'commonjs');
  mkdirSync(suite);
  writeJson(join(suite, 'package.json'), { name: 'commonjs', private: true });
  writeFileSync(
    join(suite, 'playwright.config.ts'),
    "export default { reporter: [['@given-js/playwright/reporter']] };\n",
  );
  writeFileSync(
    join(suite, 'coffee.spec.ts'),
    [
      "import { scenario, test, When } from '@given-js/playwright';",
      'for (const { euros } of [{ euros: 1 }, { euros: 2 }]) {',
      '  test(`Paying ${euros}`, scenario({ row: { euros } }), () => {',
      '    When`I pay ${euros}`;',
      '  });',
      '}',
    ].join('\n'),
  );
  const report = await runForReport(suite, [playwrightCli, 'test']);
  expect(report.scenarios.map((s) => [s.narration.text, s.parameters?.cases.length])).toEqual([
    ['Paying {euros}', 2],
  ]);
});

test("shards merge in another checkout's path", { timeout: 120_000 }, async () => {
  const [ran, merging] = ['ran', 'merging'].map((name) =>
    join(project, 'checkouts', name, 'suite'),
  );
  if (!ran || !merging) throw new Error('no paths');
  for (const dir of [ran, merging]) cpSync(join(project, 'commonjs'), dir, { recursive: true });
  const blobs = join(project, 'checkouts', 'blobs');
  await runNode(ran, [playwrightCli, 'test', '--reporter=blob'], {
    PLAYWRIGHT_BLOB_OUTPUT_DIR: blobs,
  });
  const merge = [playwrightCli, 'merge-reports', '--config', 'playwright.config.ts', blobs];
  const report = await runForReport(merging, merge);
  expect(report.scenarios.map((s) => s.source?.relpath)).toEqual(['coffee.spec.ts']);
});

// Each adapter's bin runs Core's one command, so either may be the one a project's `given` links.
describe.for(['vitest', 'playwright'] as const)("the packed %s adapter's given bin", (adapter) => {
  const given = (args: string[]) =>
    runNode(project, [join(installed(adapter), 'dist', 'bin.js'), ...args], {});

  test('checks the table glossary example, through Vite', { timeout: 120_000 }, async () => {
    const example = join(project, `glossary-vitest-${adapter}`);
    cpSync(join(repo, 'examples', 'table-glossary'), example, {
      recursive: true,
      filter: (source) => !/[\\/](node_modules|report\.json|package\.json)$/.test(source),
    });
    const config = join(example, 'vitest.config.ts');
    expect(await given(['glossary', '--check', '--config', config])).toMatchObject({ code: 0 });
  });

  test('writes the module of a Playwright config, loaded by Node', async () => {
    const example = join(project, `glossary-playwright-${adapter}`);
    mkdirSync(example);
    cpSync(join(repo, 'examples', 'table-glossary', 'GLOSSARY.md'), join(example, 'GLOSSARY.md'));
    const glossary = { file: 'GLOSSARY.md', format: 'table', generate: 'pg.generated.ts' };
    writeFileSync(
      join(example, 'playwright.config.ts'),
      "import { defineConfig } from '@playwright/test';\n\n" +
        `export default defineConfig({ reporter: [['@given-js/playwright/reporter', { glossary: ${JSON.stringify(glossary)} }]] });\n`,
    );
    const config = join(example, 'playwright.config.ts');
    expect(await given(['glossary', '--config', config])).toMatchObject({ code: 0 });
    expect(readFileSync(join(example, 'pg.generated.ts'), 'utf8')).toContain(
      "import { term } from '@given-js/playwright';",
    );
  });

  test('installs the bundled skills', async () => {
    const dest = join(project, `skills-${adapter}`);
    expect(await given(['skills', 'install', '--dest', dest])).toMatchObject({ code: 0 });
    for (const skill of readdirSync(join(repo, 'packages', adapter, 'skills'))) {
      expect(existsSync(join(dest, skill, 'SKILL.md'))).toBe(true);
    }
  });
});

test('pnpm links one given bin of the two', { timeout: 120_000 }, async () => {
  await pnpm(['exec', 'given', 'skills', 'install', '--dest', 'agent-skills'], project);
  expect(existsSync(join(project, 'agent-skills', 'given-js-authoring', 'SKILL.md'))).toBe(true);
});

test('the packed core ships the script and the lock it runs pytest-given with', async () => {
  const module = join(installed('core'), 'dist', 'report', 'pytest-given.js');
  const { LOCKED_PYTEST_GIVEN } = (await import(pathToFileURL(module).href)) as {
    LOCKED_PYTEST_GIVEN: string[];
  };
  const script = LOCKED_PYTEST_GIVEN.at(-1) ?? '';
  expect(existsSync(script)).toBe(true);
  expect(existsSync(`${script}.lock`)).toBe(true);
});

/** Where the project installed a packed package: Core beside the adapters that depend on it. */
function installed(name: (typeof packages)[number]): string {
  const dir = realpathSync(
    join(project, 'node_modules', '@given-js', name === 'core' ? 'vitest' : name),
  );
  return name === 'core' ? join(dir, '..', 'core') : dir;
}

/** Copies an example into the project, whose own package.json installs the dependencies. */
function copyExample(name: string): void {
  const example = join(project, name);
  cpSync(join(repo, 'examples', name), example, {
    recursive: true,
    filter: (source) => !/[\\/](node_modules|test-results|report\.json)$/.test(source),
  });
  writeJson(join(example, 'package.json'), {
    name: readManifest(example).name,
    private: true,
    type: 'module',
  });
}

/** Copies a getting-started project into the project, whose dependencies it resolves to. */
function copyGettingStarted(adapter: keyof typeof projects): string {
  const dir = join(project, `getting-started-${adapter}`);
  cpSync(join(gettingStarted, adapter), dir, {
    recursive: true,
    filter: (source) => !/[\\/](node_modules|reports|test-results)$/.test(source),
  });
  return dir;
}

function releaseAge(): string {
  const workspace = readFileSync(join(repo, 'pnpm-workspace.yaml'), 'utf8');
  const setting = /^minimumReleaseAge: \d+$/m.exec(workspace)?.[0];
  if (setting === undefined) throw new Error('pnpm-workspace.yaml sets no minimumReleaseAge');
  return setting;
}

/**
 * The runner the project installs: the workspace's own by default, `minimum` for the lower bound
 * of the adapter's peer range, or any version.
 */
function peerVersion(adapter: string, runner: string, requested: string | undefined): string {
  const dir = join(repo, 'packages', adapter);
  if (requested === undefined) {
    const require = createRequire(join(dir, 'package.json'));
    return (require(`${runner}/package.json`) as Manifest).version;
  }
  if (requested !== 'minimum') return requested;
  const range = readManifest(dir).peerDependencies?.[runner] ?? '';
  const minimum = /^\^(\d+\.\d+\.\d+)$/.exec(range)?.[1];
  if (!minimum) throw new Error(`Cannot read a lower bound from the ${runner} range '${range}'`);
  return minimum;
}

/** Runs the pnpm that runs this suite. `pnpm test:packed` names it in npm_execpath. */
async function pnpm(args: string[], cwd: string): Promise<void> {
  const [file, fileArgs] = pnpmCommand(args, 'pnpm test:packed');
  try {
    await promisify(execFile)(file, fileArgs, { cwd });
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    throw new Error(`pnpm ${args.join(' ')} failed:\n${stdout}${stderr}`, { cause: error });
  }
}

function readManifest(dir: string): Manifest {
  return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
}
