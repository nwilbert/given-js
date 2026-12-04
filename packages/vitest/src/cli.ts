// `npx given`: what Given.js does outside a test run. `glossary` writes the module the plugin would,
// with the options read from the Vitest config, so the config stays the one place they are written.
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { GivenError } from '@given-js/core';
import { resolveConfig } from 'vitest/node';
import { syncModule } from './glossary.ts';
import { type GivenOptions, isCodeGlossary } from './reporter.ts';

const USAGE =
  'Usage: given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]\n';
const LOADERS = ['bundle', 'runner', 'native'] as const;

/** Runs `given` with `argv` in the working directory, where Vitest finds its config too. */
export async function main(argv: string[]): Promise<number> {
  const cwd = process.cwd();
  const args = parsed(argv);
  if (!args) {
    process.stderr.write(USAGE);
    return 2;
  }
  try {
    // No root: one the config sets applies, as under `vitest` without --root.
    const config = await resolveConfig({
      ...(args.config ? { config: resolve(cwd, args.config) } : {}),
      ...(args.configLoader ? { configLoader: args.configLoader } : {}),
    });
    const plugin = config.plugins.find((p) => p.name === 'given-js');
    if (!plugin) throw new GivenError('Given.js: the Vitest config has no given() plugin.');
    const { options } = plugin.api as { options: GivenOptions };
    if (options.glossary && isCodeGlossary(options.glossary)) {
      throw new GivenError(
        'Given.js: a glossary declared in code has nothing to generate; its handles are its exports.',
      );
    }
    // Without a glossary, the generator's own refusal of a missing `generate` applies.
    const glossary = options.glossary ?? { file: '', format: 'table' as const };
    const sync = syncModule(glossary, config.root, args.check ? 'check' : 'write');
    const shown = sync.files.map((f) => relative(cwd, f).replaceAll('\\', '/')).join(' and ');
    if (sync.status === 'stale') {
      process.stderr.write(`Given.js: ${shown} is stale; run npx given glossary.\n`);
      return 1;
    }
    process.stdout.write(
      sync.status === 'written'
        ? `Given.js: wrote ${shown}.\n`
        : `Given.js: ${shown} is up to date.\n`,
    );
    return 0;
  } catch (error) {
    // Exit 1 means a stale module, so a config that fails to load must not exit with it.
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(error instanceof GivenError ? `${message}\n` : `Given.js: ${message}\n`);
    return 2;
  }
}

interface Args {
  config?: string;
  configLoader?: (typeof LOADERS)[number];
  check: boolean;
}

function parsed(argv: string[]): Args | null {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: 'string' },
        configLoader: { type: 'string' },
        check: { type: 'boolean', default: false },
      },
    }));
  } catch {
    return null;
  }
  const loader = values.configLoader;
  if (positionals.length !== 1 || positionals[0] !== 'glossary') return null;
  if (loader !== undefined && !isLoader(loader)) return null;
  return {
    check: values.check,
    ...(values.config ? { config: values.config } : {}),
    ...(loader ? { configLoader: loader } : {}),
  };
}

function isLoader(value: string): value is (typeof LOADERS)[number] {
  return (LOADERS as readonly string[]).includes(value);
}
