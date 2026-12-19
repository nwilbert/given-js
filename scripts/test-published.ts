// Runs the getting-started projects (test/getting-started/) against a version on npm, each in a
// project of its own that installs its adapter with npm, as a user does: `pnpm test:published
// <version>`. The release workflow runs it after publishing, and the GitHub Release waits for it.
// Rendering the reports needs uv.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import type { Report } from '../packages/core/src/schema.ts';
import { type Adapter, gettingStarted, projects, reportProblems } from '../test/getting-started.ts';

const PACKAGES = ['core', 'vitest', 'playwright'];
// npm serves a version a few minutes after publishing it, and a staged one only once it is approved.
const WAIT_MINUTES = 120;
// The install has no lockfile, and the release workflow runs it on main, where its code can write
// the caches: what it pulls in must be a day old, as pnpm holds the workspace to an age. Only the
// packages under test are new. In the environment, since the glob must not meet a shell.
const NPM_AGE: NodeJS.ProcessEnv = {
  npm_config_min_release_age: '1',
  npm_config_min_release_age_exclude: '@given-js/*',
};

const { positionals } = parseArgs({ allowPositionals: true });
const [version] = positionals;
// The version reaches a shell, so it must be one.
if (
  positionals.length !== 1 ||
  version === undefined ||
  !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)
) {
  console.error('Usage: pnpm test:published <version>');
  process.exit(2);
}
// An npm without the setting only warns about it, and would install without the age gate.
if (
  !spawn(tmpdir(), 'npm', ['config', 'ls', '-l'], 'pipe').stdout.includes('min-release-age-exclude')
) {
  console.error('npm is too old for min-release-age: update it');
  process.exit(2);
}
await served(version);
const failures = (['vitest', 'playwright'] as const).flatMap((adapter) =>
  check(adapter, version).map((problem) => `${adapter}: ${problem}`),
);
if (failures.length > 0) {
  console.error(`The getting-started projects fail against ${version}:\n\n${failures.join('\n')}`);
  process.exitCode = 1;
} else console.log(`The getting-started projects pass against ${version} from npm.`);

/** Waits until npm serves every package at `version`. */
async function served(version: string): Promise<void> {
  const deadline = Date.now() + WAIT_MINUTES * 60_000;
  for (;;) {
    const missing = PACKAGES.filter((name) => {
      const view = ['view', `@given-js/${name}@${version}`, 'version', '--prefer-online'];
      return spawn(tmpdir(), 'npm', view, 'pipe').stdout.trim() !== version;
    });
    if (missing.length === 0) return;
    const names = missing.map((name) => `@given-js/${name}`).join(', ');
    if (Date.now() > deadline)
      throw new Error(
        `npm does not serve ${names} ${version} after ${String(WAIT_MINUTES)} minutes`,
      );
    console.log(`Waiting for npm to serve ${names} ${version}`);
    await setTimeout(30_000);
  }
}

/** Installs the adapter's project, runs it and renders its report; returns what went wrong. */
function check(adapter: Adapter, version: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), `given-published-${adapter}-`));
  try {
    cpSync(join(gettingStarted, adapter), dir, {
      recursive: true,
      filter: (source) => !/[\\/](node_modules|reports|test-results)$/.test(source),
    });
    run(
      dir,
      'npm',
      ['install', '--save-dev', '--prefer-online', `@given-js/${adapter}@${version}`],
      NPM_AGE,
    );
    if (adapter === 'playwright') {
      // A CI runner also needs the libraries the browser links against.
      const deps = process.env.CI ? ['--with-deps'] : [];
      run(dir, 'npx', ['playwright', 'install', ...deps, '--only-shell', 'chromium']);
      run(dir, 'npx', ['playwright', 'test']);
    } else run(dir, 'npx', ['vitest', 'run']);
    // Where the project's config puts the report, as the docs' page has it.
    const output = join(dir, 'reports', 'given');
    const report = JSON.parse(readFileSync(join(output, 'report.json'), 'utf8')) as Report;
    run(dir, 'npx', [
      'given',
      'report',
      'reports/given/report.json',
      '-o',
      'reports/given/report.md',
    ]);
    const markdown = readFileSync(join(output, 'report.md'), 'utf8');
    console.log(markdown);
    return [
      ...reportProblems(adapter, report),
      ...(markdown.includes(projects[adapter].scenario)
        ? []
        : ['the rendered Markdown does not name the scenario']),
    ];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Runs npm or npx in `cwd`, printing what it prints; throws unless it exits with 0. */
function run(cwd: string, command: string, args: string[], env: NodeJS.ProcessEnv = {}): void {
  const { status } = spawn(cwd, command, args, 'inherit', env);
  if (status !== 0) throw new Error(`${command} ${args.join(' ')} exited with ${String(status)}`);
}

function spawn(
  cwd: string,
  command: string,
  args: string[],
  stdio: 'inherit' | 'pipe',
  env: NodeJS.ProcessEnv = {},
) {
  // npm and npx are .cmd scripts on Windows, which only a shell starts. Every argument is a word
  // of this script's or the checked version, so the line needs no quoting.
  const { status, stdout } = spawnSync([command, ...args].join(' '), {
    cwd,
    stdio: ['ignore', stdio, stdio],
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, ...env },
  });
  return { status, stdout };
}
