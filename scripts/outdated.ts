// Lists what the repository pins that has a newer release, and fails if anything does:
// `pnpm deps:outdated`, run by hand. It covers the npm packages and pnpm in both workspaces, the
// GitHub Actions, CI's Node.js and uv, pytest-given and the dependencies in its lock, which needs uv.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { minimumReleaseAge, pnpmCommand } from './pnpm.ts';
import { PYTEST_GIVEN_SCRIPT, PYTEST_GIVEN_VERSION } from './pytest-given.ts';

const ROOT = new URL('../', import.meta.url);
const WORKFLOWS = '.github/workflows/';
const TOOL_VERSIONS = '.tool-versions';
const TOOL_RELEASE_AGE_DAYS = 7;

// Held back on purpose (AGENTS.md, Dependencies), so only a release within the range is news.
const HELD_BACK = new Map([
  ['typescript', '<7'],
  ['@types/node', '<25'],
]);

export interface Pin {
  name: string;
  current: string;
  file: string;
}

export interface Update extends Pin {
  latest: string;
}

export interface NodeRelease {
  version: string;
  date: string;
}

export interface GitHubRelease {
  tag_name: string;
  published_at: string;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const updates = [
    ...npmUpdates(
      pnpm(['outdated', '-r', '--format', 'json']),
      'package.json',
      newestNpm(releaseCutoff('pnpm-workspace.yaml')),
    ),
    ...npmUpdates(
      pnpm(['--dir', 'website', 'outdated', '--format', 'json']),
      'website/package.json',
      newestNpm(releaseCutoff('website/pnpm-workspace.yaml')),
    ),
    ...(await actionUpdates()),
    ...(await nodeUpdates()),
    ...(await uvUpdates()),
    ...(await pytestGivenUpdates()),
    ...lockUpdates(uvLockUpgrade(), `${PYTEST_GIVEN_SCRIPT}.lock`),
  ];
  if (updates.length > 0) {
    console.error(listing(updates));
    process.exitCode = 1;
  } else console.log('Every pinned dependency is at its latest release.');
}

/**
 * The updates in the output of `pnpm outdated --format json`. `newest` answers the newest release
 * a spec such as `typescript@<7` allows.
 */
export function npmUpdates(
  stdout: string,
  file: string,
  newest: (spec: string) => string,
): Update[] {
  const { error, ...packages } = JSON.parse(stdout) as PnpmOutdated;
  // A package named error has versions; pnpm's own failure has a message.
  if (error?.message !== undefined) throw new Error(`pnpm outdated failed: ${error.message}`);
  return Object.entries(packages).flatMap(([name, { current, latest }]) => {
    const range = HELD_BACK.get(name);
    const target = range === undefined ? latest : newest(`${name}@${range}`);
    return target === current ? [] : [{ name, current, latest: target, file }];
  });
}

/**
 * The newest release `spec` allows that was published by `cutoff`. `newest` answers the newest
 * release a spec allows, and a spec narrows with each release passed over.
 */
export function newestPublishedBy(
  spec: string,
  cutoff: Date,
  newest: (spec: string) => string,
  published: Record<string, string>,
): string {
  for (let narrowed = spec; ;) {
    const version = newest(narrowed);
    const time = published[version];
    if (time === undefined) throw new Error(`npm gives no publish time for ${spec}: ${version}`);
    if (new Date(time) <= cutoff) return version;
    narrowed = `${narrowed} <${version}`;
  }
}

/** The updates `uv lock --upgrade --dry-run` lists, which it writes to stderr. */
export function lockUpdates(stderr: string, file: string): Update[] {
  const updates = [...stderr.matchAll(/^Update (\S+) v(.+) -> v(.+)$/gm)].map(
    ([, name = '', current = '', latest = '']) => ({ name, current, latest, file }),
  );
  if (updates.length === 0 && !stderr.includes('No lockfile changes detected')) {
    throw new Error(`uv lock did not say what it would update:\n${stderr.trim()}`);
  }
  return updates;
}

/** The actions a workflow uses, each once, at the version its comment names. */
export function actionPins(workflow: string, file: string): Pin[] {
  const pins = new Map<string, Pin>();
  for (const [line] of workflow.matchAll(/^\s*(?:- )?uses:.*$/gm)) {
    const [, name, current] =
      /uses: ([^/\s]+\/[^/@\s]+)\S*@[0-9a-f]{40} # (v\S+)\s*$/.exec(line) ?? [];
    if (name === undefined || current === undefined) {
      throw new Error(
        `${file}: "${line.trim()}" is not pinned as <action>@<commit SHA> # v<version>.`,
      );
    }
    pins.set(`${name}@${current}`, { name, current, file });
  }
  return [...pins.values()];
}

/** The exact Node.js version a .tool-versions pins, read with setup-node's own pattern. */
export function nodePin(toolVersions: string, file: string): Pin {
  const current = /^(?:node(?:js)?\s+)?v?(\S+)$/m.exec(toolVersions)?.[1];
  if (current === undefined || !/^\d+\.\d+\.\d+$/.test(current)) {
    throw new Error(`${file} pins no exact Node.js version that setup-node reads.`);
  }
  return { name: 'node', current, file };
}

/** The newest release of `current`'s major published by `cutoff`; `releases` lists the newest first. */
export function newestNode(current: string, cutoff: Date, releases: NodeRelease[]): string {
  const [major = ''] = current.split('.');
  const release = releases.find(
    ({ version, date }) => version.startsWith(`v${major}.`) && new Date(date) <= cutoff,
  );
  if (release === undefined) {
    const day = cutoff.toISOString().slice(0, 10);
    throw new Error(`nodejs.org lists no Node.js ${major} published by ${day}.`);
  }
  return release.version.slice(1);
}

/** The exact uv version a .tool-versions pins. */
export function uvPin(toolVersions: string, file: string): Pin {
  const current = /^uv (\d+\.\d+\.\d+)$/m.exec(toolVersions)?.[1];
  if (current === undefined) throw new Error(`${file} pins no exact uv version.`);
  return { name: 'uv', current, file };
}

/**
 * The newest release published by `cutoff` that setup-uv can check: `checksums` names those it
 * bundles, as `<platform>-<version>`. `releases` lists the newest first.
 */
export function newestUv(cutoff: Date, releases: GitHubRelease[], checksums: string[]): string {
  const release = releases.find(
    ({ tag_name, published_at }) =>
      new Date(published_at) <= cutoff && checksums.some((name) => name.endsWith(`-${tag_name}`)),
  );
  if (release === undefined) {
    const day = cutoff.toISOString().slice(0, 10);
    throw new Error(
      `GitHub lists no uv published by ${day} that the pinned setup-uv has a checksum of.`,
    );
  }
  return release.tag_name;
}

export function outdated(pins: Pin[], latest: Map<string, string>): Update[] {
  return pins.flatMap((pin) => {
    const release = latest.get(pin.name);
    return release === undefined || release === pin.current ? [] : [{ ...pin, latest: release }];
  });
}

/** A line per update, with every file that pins it. */
export function listing(updates: Update[]): string {
  const files = new Map<string, string[]>();
  for (const { name, current, latest, file } of updates) {
    const update = `${name} ${current} → ${latest}`;
    files.set(update, [...(files.get(update) ?? []), file]);
  }
  return [...files].map(([update, names]) => `${update} (${names.join(', ')})`).join('\n');
}

type PnpmOutdated = Record<string, { current: string; latest: string; message?: string }>;

/**
 * The newest release a spec allows that pnpm would install: `pnpm outdated` keeps to the release
 * age, `pnpm view` does not.
 */
function newestNpm(cutoff: Date): (spec: string) => string {
  return (spec) => {
    const published = JSON.parse(pnpm(['view', spec, 'time', '--json'])) as Record<string, string>;
    const view = (narrowed: string): string =>
      JSON.parse(pnpm(['view', narrowed, 'version', '--json'])) as string;
    return newestPublishedBy(spec, cutoff, view, published);
  };
}

function releaseCutoff(workspaceFile: string): Date {
  const minutes = minimumReleaseAge(readFileSync(new URL(workspaceFile, ROOT), 'utf8'));
  return new Date(Date.now() - minutes * 60_000);
}

/** Runs the pnpm that runs this script, for its output: `pnpm outdated` exits with 1 on updates. */
function pnpm(args: string[]): string {
  const [file, fileArgs] = pnpmCommand(args, 'pnpm deps:outdated');
  const result = spawnSync(file, fileArgs, { cwd: ROOT, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (!result.stdout) throw new Error(`pnpm ${args.join(' ')} failed:\n${result.stderr}`);
  return result.stdout;
}

async function actionUpdates(): Promise<Update[]> {
  const pins = readdirSync(new URL(WORKFLOWS, ROOT)).flatMap((name) => {
    const file = `${WORKFLOWS}${name}`;
    return actionPins(readFileSync(new URL(file, ROOT), 'utf8'), file);
  });
  const latest = new Map<string, string>();
  for (const name of new Set(pins.map((pin) => pin.name))) {
    const url = `https://api.github.com/repos/${name}/releases/latest`;
    const release = (await fetchJson(url)) as { tag_name: string };
    latest.set(name, release.tag_name);
  }
  return outdated(pins, latest);
}

async function nodeUpdates(): Promise<Update[]> {
  const pin = nodePin(toolVersions(), TOOL_VERSIONS);
  const releases = (await fetchJson('https://nodejs.org/dist/index.json')) as NodeRelease[];
  return outdated([pin], new Map([[pin.name, newestNode(pin.current, toolCutoff(), releases)]]));
}

async function uvUpdates(): Promise<Update[]> {
  const pin = uvPin(toolVersions(), TOOL_VERSIONS);
  const url = 'https://api.github.com/repos/astral-sh/uv/releases?per_page=100';
  const releases = (await fetchJson(url)) as GitHubRelease[];
  const checksums = Object.keys((await fetchJson(uvChecksumsUrl())) as Record<string, string>);
  return outdated([pin], new Map([[pin.name, newestUv(toolCutoff(), releases, checksums)]]));
}

/** The checksums the setup-uv that CI pins bundles, at that commit. */
function uvChecksumsUrl(): string {
  const workflow = readFileSync(new URL(`${WORKFLOWS}ci.yml`, ROOT), 'utf8');
  const sha = /astral-sh\/setup-uv@([0-9a-f]{40})/.exec(workflow)?.[1];
  if (sha === undefined) throw new Error(`${WORKFLOWS}ci.yml pins no setup-uv.`);
  return `https://raw.githubusercontent.com/astral-sh/setup-uv/${sha}/src/download/checksum/known-checksums.json`;
}

function toolVersions(): string {
  return readFileSync(new URL(TOOL_VERSIONS, ROOT), 'utf8');
}

function toolCutoff(): Date {
  return new Date(Date.now() - TOOL_RELEASE_AGE_DAYS * 24 * 60 * 60_000);
}

async function pytestGivenUpdates(): Promise<Update[]> {
  const url = 'https://pypi.org/pypi/pytest-given/json';
  const { info } = (await fetchJson(url)) as { info: { version: string } };
  const pin = {
    name: 'pytest-given',
    current: PYTEST_GIVEN_VERSION,
    file: PYTEST_GIVEN_SCRIPT,
  };
  return outdated([pin], new Map([[pin.name, info.version]]));
}

/** What upgrading pytest-given's lock would change, leaving out the last 7 days, as its script does. */
function uvLockUpgrade(): string {
  const args = ['lock', '--upgrade', '--dry-run', '--script', PYTEST_GIVEN_SCRIPT];
  const result = spawnSync('uv', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.error) throw result.error;
  return result.stderr;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await globalThis.fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
  return response.json();
}
