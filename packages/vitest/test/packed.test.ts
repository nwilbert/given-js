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
import { validateReport } from '../../core/test/validate.ts';
import { examples, normalized, readGolden, repo, runForReport, writeJson } from './golden.ts';

interface Manifest {
  name: string;
  version: string;
  packageManager?: string;
  peerDependencies?: Record<string, string>;
}

const packages = ['core', 'vitest'] as const;
const vitestVersion = packedVitestVersion(process.env.GIVEN_PACKED_VITEST);

const root = mkdtempSync(join(tmpdir(), 'given-packed-'));
const project = join(root, 'project');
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
      '@given-js/vitest': `file:../${tarballs.vitest}`,
      vitest: vitestVersion,
    },
  });
  // The packed @given-js/vitest depends on @given-js/core at a version npm need not have.
  writeFileSync(
    join(project, 'pnpm-workspace.yaml'),
    `overrides:\n  '@given-js/core': 'file:../${tarballs.core}'\n`,
  );
  // pnpm defaults to a frozen lockfile in CI, and this project has none.
  await pnpm(['install', '--no-frozen-lockfile'], project);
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
  const adapter = realpathSync(join(project, 'node_modules', '@given-js', 'vitest'));
  const dist = join(adapter, '..', name, 'dist');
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

describe.for(examples)('the %s example against the packed packages', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    const example = join(project, name);
    cpSync(join(repo, 'examples', name), example, {
      recursive: true,
      filter: (source) => !/[\\/](node_modules|report\.json)$/.test(source),
    });
    // The project's own package.json installs the dependencies; the example keeps its name.
    writeJson(join(example, 'package.json'), {
      name: readManifest(example).name,
      private: true,
      type: 'module',
    });
    const report = await runForReport(project, [
      join(project, 'node_modules', 'vitest', 'vitest.mjs'),
      'run',
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      '--reporter=dot',
      '--config',
      join(name, config),
    ]);
    expect(validateReport(report)).toEqual([]);
    expect(normalized(report)).toEqual(readGolden(name));
  });
});

test('the packed given bin checks the table glossary example', { timeout: 120_000 }, async () => {
  const example = join(project, 'glossary-cli');
  cpSync(join(repo, 'examples', 'table-glossary'), example, {
    recursive: true,
    filter: (source) => !/[\\/](node_modules|report\.json|package\.json)$/.test(source),
  });
  // Resolves the config through Vite, as a project's own `npx given glossary` does.
  await pnpm(
    ['exec', 'given', 'glossary', '--check', '--config', join('glossary-cli', 'vitest.config.ts')],
    project,
  );
});

test('the packed given bin installs the bundled skills', { timeout: 120_000 }, async () => {
  const dest = join(project, 'agent-skills');
  await pnpm(['exec', 'given', 'skills', 'install', '--dest', 'agent-skills'], project);
  for (const skill of readdirSync(join(repo, 'packages', 'vitest', 'skills'))) {
    expect(existsSync(join(dest, skill, 'SKILL.md'))).toBe(true);
  }
});

test('the packed core ships the script and the lock it runs pytest-given with', async () => {
  const adapter = realpathSync(join(project, 'node_modules', '@given-js', 'vitest'));
  const module = join(adapter, '..', 'core', 'dist', 'report', 'pytest-given.js');
  const { LOCKED_PYTEST_GIVEN } = (await import(pathToFileURL(module).href)) as {
    LOCKED_PYTEST_GIVEN: string[];
  };
  const script = LOCKED_PYTEST_GIVEN.at(-1) ?? '';
  expect(existsSync(script)).toBe(true);
  expect(existsSync(`${script}.lock`)).toBe(true);
});

/**
 * The Vitest the project installs: the workspace's own by default, `minimum` for the lower bound
 * of @given-js/vitest's peer range, or any version.
 */
function packedVitestVersion(requested: string | undefined): string {
  if (requested === undefined) {
    return (createRequire(import.meta.url)('vitest/package.json') as Manifest).version;
  }
  if (requested !== 'minimum') return requested;
  const range = readManifest(join(repo, 'packages', 'vitest')).peerDependencies?.vitest ?? '';
  const minimum = /^\^(\d+\.\d+\.\d+)$/.exec(range)?.[1];
  if (!minimum) throw new Error(`Cannot read a lower bound from the Vitest peer range '${range}'`);
  return minimum;
}

/** Runs the pnpm that runs this suite. `pnpm test:packed` names it in npm_execpath. */
async function pnpm(args: string[], cwd: string): Promise<void> {
  const pnpmPath = process.env.npm_execpath;
  if (!pnpmPath) throw new Error('Run this suite through pnpm: pnpm test:packed');
  // pnpm is either a script for Node or a standalone executable.
  const [file, fileArgs] = /\.[cm]?js$/.test(pnpmPath)
    ? [process.execPath, [pnpmPath, ...args]]
    : [pnpmPath, args];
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
