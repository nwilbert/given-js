// The adapters a project installs. Core imports no runner, so each adapter finds and reads its
// runner's config through its `command` entry: the bin's own adapter directly, the other as the
// project installs it.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GivenError, invariant, messageOf } from '../errors.ts';
import type { GlossaryOption } from '../glossary/option.ts';
import { relPath } from '../paths.ts';

/** What an adapter's `command` entry exports for `given glossary`. */
export interface CommandAdapter {
  /** The runner, as messages name it. */
  runner: string;
  /** The options of `given glossary` that only this runner's configs take, each with its values. */
  options: Readonly<Record<string, readonly string[]>>;
  /**
   * The glossary option of the config `file`, absolute, or of the one the runner finds by itself in
   * the working directory: null where it finds none. Read with those of `options` given.
   */
  readGlossaryConfig(
    file: string | undefined,
    options: Readonly<Record<string, string>>,
  ): Promise<GlossaryConfig | WithoutGiven | null>;
}

export interface GlossaryConfig {
  glossary: GlossaryOption | undefined;
  /** The directory the option's paths are relative to. */
  root: string;
}

/** A config that uses no Given.js, with the refusal of it where the command needs it. */
export interface WithoutGiven {
  withoutGiven: string;
}

/** What Core knows of an adapter before it loads one: the package, and how its configs' names start. */
interface KnownAdapter {
  adapter: string;
  prefixes: readonly string[];
}

const ADAPTERS: KnownAdapter[] = [
  { adapter: '@given-js/vitest', prefixes: ['vitest', 'vite'] },
  { adapter: '@given-js/playwright', prefixes: ['playwright'] },
];

/** An adapter the project installs. */
export interface Adapter extends KnownAdapter {
  command: CommandAdapter;
}

/** The adapter whose bin runs the command. */
export interface OwnAdapter {
  /** Its package name. */
  adapter: string;
  /** Its `command` entry. */
  command: CommandAdapter;
  /** The directory of the agent skills it bundles. */
  skills: string;
}

/** The adapters the project installs: the bin's own, and each other it resolves from the project. */
export async function installedAdapters(own: OwnAdapter, cwd: string): Promise<Adapter[]> {
  const adapters: Adapter[] = [];
  for (const known of ADAPTERS) {
    const command = known.adapter === own.adapter ? own.command : await resolved(known, cwd);
    if (command) adapters.push({ ...known, command });
  }
  return adapters;
}

/** The adapter of the config `file`: the one its name says, or the only one the project installs. */
export function adapterOf(file: string, adapters: Adapter[], cwd: string): Adapter {
  const shown = relPath(cwd, file);
  const known = ADAPTERS.find(({ prefixes }) => prefixes.some((p) => basename(file).startsWith(p)));
  if (known) {
    const adapter = adapters.find((a) => a.adapter === known.adapter);
    if (!adapter) {
      throw new GivenError(`${shown} needs ${known.adapter}, which the project does not install.`);
    }
    return adapter;
  }
  const [only, other] = adapters;
  invariant(only, "the bin's own adapter is among those the project installs");
  if (other) {
    const runners = runnersOf(adapters);
    const prefixes = listed(
      adapters.flatMap((a) => a.prefixes),
      'nor',
    );
    throw new GivenError(
      `cannot tell whether ${shown} configures ${runners}: its name starts with neither ` +
        `${prefixes}, and the project installs the adapter of each.`,
    );
  }
  return only;
}

/** The adapters' runners, as `Vitest or Playwright`. */
export function runnersOf(adapters: Adapter[]): string {
  return listed(
    adapters.map(({ command }) => command.runner),
    'or',
  );
}

/** `a`, `a or b`, `a, b or c`. */
function listed(words: string[], last: 'or' | 'nor'): string {
  const head = words.slice(0, -1).join(', ');
  return head ? `${head} ${last} ${words.at(-1) ?? ''}` : words.join('');
}

/** The `command` entry of the adapter, or null where the project does not install it. */
async function resolved(known: KnownAdapter, cwd: string): Promise<CommandAdapter | null> {
  // Looked up as Node does without NODE_PATH, which pnpm's bins set to its hoisted packages: an
  // adapter there is one the project need not install.
  for (let dir = cwd; ; dir = dirname(dir)) {
    const manifest = join(dir, 'node_modules', known.adapter, 'package.json');
    if (existsSync(manifest)) return loaded(known, manifest);
    if (dirname(dir) === dir) return null;
  }
}

/**
 * The adapter's `command` entry. Where it fails to load, as from a release without one, an entry
 * that fails only once the command reads a config with it.
 */
async function loaded(known: KnownAdapter, manifest: string): Promise<CommandAdapter> {
  try {
    // The package resolves its own name through its exports.
    const entry = createRequire(manifest).resolve(`${known.adapter}/command`);
    return (await import(pathToFileURL(entry).href)) as CommandAdapter;
  } catch (error) {
    const failure = new GivenError(
      `${known.adapter} fails to load its command entry, which reads its runner's configs: ` +
        `${messageOf(error).replace(/\.$/, '')}. Install the same release of every Given.js adapter.`,
    );
    return {
      runner: known.adapter,
      options: {},
      readGlossaryConfig: () => Promise.reject(failure),
    };
  }
}
