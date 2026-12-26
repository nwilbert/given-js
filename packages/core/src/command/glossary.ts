// `given glossary`: writes or checks the modules of term handles that the configs of the project's
// runners generate.
import { resolve } from 'node:path';
import { GivenError, invariant } from '../errors.ts';
import { syncGlossaryModule } from '../glossary/generate.ts';
import { generatesModule, isCodeGlossary } from '../glossary/option.ts';
import type { GlossaryOptions } from '../glossary/read.ts';
import { relPath } from '../paths.ts';
import {
  type Adapter,
  adapterOf,
  type GlossaryConfig,
  runnersOf,
  type WithoutGiven,
} from './adapters.ts';

export interface GlossaryArgs {
  command: 'glossary';
  config?: string;
  /** The options given of those an adapter declares, by name. */
  runnerOptions: Record<string, string>;
  check: boolean;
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
