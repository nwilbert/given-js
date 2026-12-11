// `given glossary`: writes or checks the modules of term handles that the configs of the project's
// runners generate. Core imports no runner, so each adapter reads its runner's config through its
// `command` entry: the bin's own adapter directly, the other as the project installs it.
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GivenError } from '../errors.ts';
import { syncGlossaryModule } from '../glossary/generate.ts';
import { type GlossaryOption, isCodeGlossary } from '../glossary/option.ts';
import type { GlossaryOptions } from '../glossary/read.ts';
import { relPath } from '../paths.ts';
import type { GlossaryArgs, OwnAdapter } from './main.ts';

export const CONFIG_LOADERS = ['bundle', 'runner', 'native'] as const;
export type ConfigLoader = (typeof CONFIG_LOADERS)[number];

/** What an adapter's `command` entry exports for `given glossary`. */
export interface CommandAdapter {
  /**
   * The glossary option of a config: `file`, absolute, or the one the runner finds in the working
   * directory. `configLoader` is Vitest's option.
   */
  readGlossaryConfig(
    file: string | undefined,
    configLoader: ConfigLoader | undefined,
  ): Promise<GlossaryConfig>;
}

export interface GlossaryConfig {
  glossary: GlossaryOption | undefined;
  /** The directory the option's paths are relative to. */
  root: string;
}

interface Runner {
  name: string;
  adapter: string;
  /** A config file the runner finds by itself. */
  found: RegExp;
  /** A config file that `--config` names for this runner. */
  named: RegExp;
}

const RUNNERS: Runner[] = [
  {
    name: 'Vitest',
    adapter: '@given-js/vitest',
    found: /^vite(st)?\.config\.[cm]?[jt]s$/,
    named: /^vite/,
  },
  {
    name: 'Playwright',
    adapter: '@given-js/playwright',
    found: /^playwright\.config\.[cm]?[jt]s$/,
    named: /^playwright/,
  },
];

interface Target {
  runner: Runner;
  command: CommandAdapter;
  file: string | undefined;
}

/** The lines to print, and the modules `--check` found stale. */
export async function glossary(
  args: GlossaryArgs,
  own: OwnAdapter,
  cwd: string,
): Promise<{ lines: string[]; stale: string[] }> {
  const targets = args.config
    ? [await named(resolve(cwd, args.config), own, cwd)]
    : await found(own, cwd);
  const configs: { runner: Runner; root: string; options: GlossaryOptions }[] = [];
  for (const { runner, command, file } of targets) {
    const { glossary, root } = await command.readGlossaryConfig(file, args.configLoader);
    if (isCodeGlossary(glossary)) {
      throw new GivenError(
        'a glossary declared in code has nothing to generate; its handles are its exports.',
      );
    }
    // Without a glossary, the generator's own refusal of a missing `generate` applies.
    configs.push({ runner, root, options: glossary ?? { file: '', format: 'table' } });
  }
  refuseShared(configs, cwd);
  const lines: string[] = [];
  const stale: string[] = [];
  for (const { runner, root, options } of configs) {
    const sync = syncGlossaryModule(options, root, runner.adapter, args.check ? 'check' : 'write');
    const shown = sync.files.map((f) => relPath(cwd, f)).join(' and ');
    if (sync.status === 'stale') stale.push(shown);
    else lines.push(sync.status === 'written' ? `wrote ${shown}.` : `${shown} is up to date.`);
  }
  return { lines, stale };
}

/** The configs in `cwd` that a runner finds by itself, of the adapters the project installs. */
async function found(own: OwnAdapter, cwd: string): Promise<Target[]> {
  const files = readdirSync(cwd);
  const targets: Target[] = [];
  for (const runner of RUNNERS) {
    if (!files.some((file) => runner.found.test(file))) continue;
    const command = await commandOf(runner, own, cwd);
    if (command) targets.push({ runner, command, file: undefined });
  }
  if (targets.length === 0) {
    throw new GivenError('found no Vitest or Playwright config here; name one with --config.');
  }
  return targets;
}

/** The runner of the config `file` names: by its name, or the only one the project installs. */
async function named(file: string, own: OwnAdapter, cwd: string): Promise<Target> {
  const shown = relPath(cwd, file);
  const runner = RUNNERS.find((r) => r.named.test(basename(file)));
  if (runner) {
    const command = await commandOf(runner, own, cwd);
    if (!command) {
      throw new GivenError(`${shown} needs ${runner.adapter}, which the project does not install.`);
    }
    return { runner, command, file };
  }
  const installed: Target[] = [];
  for (const r of RUNNERS) {
    const command = await commandOf(r, own, cwd);
    if (command) installed.push({ runner: r, command, file });
  }
  // The bin's own adapter is always installed.
  const [only] = installed;
  if (installed.length > 1 || !only) {
    throw new GivenError(
      `cannot tell whether ${shown} configures Vitest or Playwright: its name starts with ` +
        'neither vitest, vite nor playwright, and the project installs both adapters.',
    );
  }
  return only;
}

/** The `command` entry of the runner's adapter, or null where the project does not install it. */
async function commandOf(
  runner: Runner,
  own: OwnAdapter,
  cwd: string,
): Promise<CommandAdapter | null> {
  if (runner.adapter === own.adapter) return own.command;
  // Looked up as Node does without NODE_PATH, which pnpm's bins set to its hoisted packages: an
  // adapter there is one the project need not install.
  for (let dir = cwd; ; dir = dirname(dir)) {
    const manifest = join(dir, 'node_modules', runner.adapter, 'package.json');
    if (existsSync(manifest)) {
      // The package resolves its own name through its exports.
      const entry = createRequire(manifest).resolve(`${runner.adapter}/command`);
      return (await import(pathToFileURL(entry).href)) as CommandAdapter;
    }
    if (dirname(dir) === dir) return null;
  }
}

/**
 * Refuses two configs that generate one module: each adapter's module imports its handles from
 * itself, so each run would rewrite the other's, and `--check` would fail one of them.
 */
function refuseShared(
  configs: { runner: Runner; root: string; options: GlossaryOptions }[],
  cwd: string,
): void {
  const [first, second] = configs.map(({ runner, root, options }) => ({
    runner,
    module: options.generate === undefined ? null : resolve(root, options.generate),
  }));
  if (first?.module && first.module === second?.module) {
    throw new GivenError(
      `the ${first.runner.name} and the ${second.runner.name} config both generate ` +
        `${relPath(cwd, first.module)}; give each its own module, since each imports its term ` +
        'handles from its own adapter.',
    );
  }
}
