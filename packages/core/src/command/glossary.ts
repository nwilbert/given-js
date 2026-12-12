// `given glossary`: writes or checks the modules of term handles that the configs of the project's
// runners generate. Core imports no runner, so each adapter finds and reads its runner's config
// through its `command` entry: the bin's own adapter directly, the other as the project installs it.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GivenError, invariant, messageOf } from '../errors.ts';
import { syncGlossaryModule } from '../glossary/generate.ts';
import { generatesModule, type GlossaryOption, isCodeGlossary } from '../glossary/option.ts';
import type { GlossaryOptions } from '../glossary/read.ts';
import { relPath } from '../paths.ts';
import type { GlossaryArgs, OwnAdapter } from './main.ts';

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

interface AdapterConfig extends GlossaryConfig {
  adapter: Adapter;
}

type ConfigRead = AdapterConfig | (WithoutGiven & { adapter: Adapter });

/** A config whose glossary generates a module. */
interface Generating {
  adapter: Adapter;
  root: string;
  options: GlossaryOptions;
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

/** The lines to print, and the modules `--check` found stale. */
export async function glossary(
  args: GlossaryArgs,
  adapters: Adapter[],
  cwd: string,
): Promise<{ lines: string[]; stale: string[] }> {
  const readOne = async (adapter: Adapter, file: string | undefined) => {
    const { options } = adapter.command;
    const given = Object.entries(args.runnerOptions).filter(([name]) => name in options);
    const config = await adapter.command.readGlossaryConfig(file, Object.fromEntries(given));
    return config && { adapter, ...config };
  };
  let read: ConfigRead[];
  if (args.config) {
    const file = resolve(cwd, args.config);
    const config = await readOne(adapterOf(file, adapters, cwd), file);
    invariant(config, 'an adapter reads the config it is given, or fails');
    read = [config];
  } else read = await readFound(adapters, readOne);
  refuseUnread(args.runnerOptions, read, adapters);
  const configs = usingGiven(read);
  const generated: Generating[] = [];
  for (const { adapter, glossary, root } of args.config ? configs : generatingOnes(configs)) {
    if (isCodeGlossary(glossary)) {
      throw new GivenError(
        'a glossary declared in code has nothing to generate; its handles are its exports.',
      );
    }
    // Without a glossary, the generator's own refusal of a missing `generate` applies.
    generated.push({ adapter, root, options: glossary ?? { file: '', format: 'table' } });
  }
  refuseShared(generated, cwd);
  const lines: string[] = [];
  const stale: string[] = [];
  for (const { adapter, root, options } of generated) {
    const sync = syncGlossaryModule(options, root, adapter.adapter, args.check ? 'check' : 'write');
    const shown = sync.files.map((f) => relPath(cwd, f)).join(' and ');
    if (sync.status === 'stale') stale.push(shown);
    else lines.push(sync.status === 'written' ? `wrote ${shown}.` : `${shown} is up to date.`);
  }
  return { lines, stale };
}

/** The configs that use Given.js. Where none does, refuses the first. */
function usingGiven(read: ConfigRead[]): AdapterConfig[] {
  const configs = read.filter((config): config is AdapterConfig => !('withoutGiven' in config));
  const [first] = read;
  if (configs.length === 0 && first && 'withoutGiven' in first) {
    throw new GivenError(first.withoutGiven);
  }
  return configs;
}

/** The configs found that generate a module; all of them where none does, for their refusals. */
function generatingOnes(configs: AdapterConfig[]): AdapterConfig[] {
  const generating = configs.filter(({ glossary }) => generatesModule(glossary));
  return generating.length > 0 ? generating : configs;
}

/** The config each runner finds by itself, of the adapters the project installs. */
async function readFound(
  adapters: Adapter[],
  read: (adapter: Adapter, file: undefined) => Promise<ConfigRead | null>,
): Promise<ConfigRead[]> {
  const configs: ConfigRead[] = [];
  for (const adapter of adapters) {
    const config = await read(adapter, undefined);
    if (config) configs.push(config);
  }
  if (configs.length === 0) {
    throw new GivenError(`found no ${runnersOf(adapters)} config here; name one with --config.`);
  }
  return configs;
}

/** The adapter of the config `file`: the one its name says, or the only one the project installs. */
function adapterOf(file: string, adapters: Adapter[], cwd: string): Adapter {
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

/** Refuses a runner's option where the command read no config of that runner. */
function refuseUnread(
  given: Record<string, string>,
  configs: ConfigRead[],
  adapters: Adapter[],
): void {
  for (const name of Object.keys(given)) {
    if (configs.some(({ adapter }) => name in adapter.command.options)) continue;
    const runners = runnersOf(adapters.filter(({ command }) => name in command.options));
    throw new GivenError(
      `--${name} is for a ${runners} config, and given glossary reads none here.`,
    );
  }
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

/**
 * Refuses two configs that generate one module: each adapter's module imports its handles from
 * itself, so each run would rewrite the other's, and `--check` would fail one of them.
 */
function refuseShared(configs: Generating[], cwd: string): void {
  const generating = new Map<string, Adapter>();
  for (const { adapter, root, options } of configs) {
    if (options.generate === undefined) continue;
    const module = resolve(root, options.generate);
    const first = generating.get(module);
    if (first) {
      throw new GivenError(
        `the ${first.command.runner} and the ${adapter.command.runner} config both generate ` +
          `${relPath(cwd, module)}; give each its own module, since each imports its term ` +
          'handles from its own adapter.',
      );
    }
    generating.set(module, adapter);
  }
}

/** The adapters' runners, as `Vitest or Playwright`. */
function runnersOf(adapters: Adapter[]): string {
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
