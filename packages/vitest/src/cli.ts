// `npx given`: what Given.js does outside a test run. `glossary` writes the module the plugin would,
// with the options read from the Vitest config, so the config stays the one place they are written.
// `skills install` mirrors the agent skills this package bundles into a project. `report`,
// `citations` and `delta` are pytest-given's commands, run as the release this one was tested with.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { GivenError, relPath, runPytestGiven } from '@given-js/core';
import { messageOf, prefixed } from './errors.ts';
import { isCodeGlossary, syncModule } from './glossary.ts';
import type { GivenOptions } from './reporter.ts';
import { checkSkills, installSkills } from './skills.ts';

const USAGE =
  'Usage: given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]\n' +
  '       given skills install [--dest <dir>] [--check]\n' +
  '       given <report|citations|delta> [<argument>...]\n';
const PYTEST_GIVEN_COMMANDS = ['report', 'citations', 'delta'];
const LOADERS = ['bundle', 'runner', 'native'] as const;
// From src/ and from dist/ alike, the package's skills/ directory.
const BUNDLED_SKILLS = fileURLToPath(new URL('../skills/', import.meta.url));

/** Runs `given` with `argv` in the working directory, where Vitest finds its config too. */
export async function main(argv: string[]): Promise<number> {
  try {
    // Before any parsing: the options are pytest-given's.
    if (PYTEST_GIVEN_COMMANDS.includes(argv[0] ?? '')) return runPytestGiven(argv);
    const cwd = process.cwd();
    const args = parsed(argv);
    if (!args) {
      process.stderr.write(USAGE);
      return 2;
    }
    return args.command === 'skills' ? skills(args, cwd) : await glossary(args, cwd);
  } catch (error) {
    // Exit 1 means drift, so a config that fails to load must not exit with it.
    const message = messageOf(error);
    process.stderr.write(`${prefixed(message)}\n`);
    return 2;
  }
}

async function glossary(args: GlossaryArgs, cwd: string): Promise<number> {
  // Imported here, so `skills install` never loads Vitest.
  const { resolveConfig } = await import('vitest/node');
  // No root: one the config sets applies, as under `vitest` without --root.
  const config = await resolveConfig({
    ...(args.config ? { config: resolve(cwd, args.config) } : {}),
    ...(args.configLoader ? { configLoader: args.configLoader } : {}),
  });
  const plugin = config.plugins.find((p) => p.name === 'given-js');
  if (!plugin) throw new GivenError('the Vitest config has no given() plugin.');
  const { options } = plugin.api as { options: GivenOptions };
  if (isCodeGlossary(options.glossary)) {
    throw new GivenError(
      'a glossary declared in code has nothing to generate; its handles are its exports.',
    );
  }
  // Without a glossary, the generator's own refusal of a missing `generate` applies.
  const glossary = options.glossary ?? { file: '', format: 'table' };
  const sync = syncModule(glossary, config.root, args.check ? 'check' : 'write');
  const shown = sync.files.map((f) => relPath(cwd, f)).join(' and ');
  if (sync.status === 'stale') {
    process.stderr.write(`${prefixed(`${shown} is stale; run npx given glossary.`)}\n`);
    return 1;
  }
  process.stdout.write(
    sync.status === 'written'
      ? `${prefixed(`wrote ${shown}.`)}\n`
      : `${prefixed(`${shown} is up to date.`)}\n`,
  );
  return 0;
}

function skills(args: SkillsArgs, cwd: string): number {
  const dest = resolve(cwd, args.dest);
  const show = (path: string) => relPath(cwd, path);
  if (!args.check) {
    print(installSkills(BUNDLED_SKILLS, dest, show));
    return 0;
  }
  const findings = checkSkills(BUNDLED_SKILLS, dest, show);
  print(findings.length > 0 ? findings : [`skills in sync: ${show(dest)}`]);
  return findings.length > 0 ? 1 : 0;
}

function print(lines: string[]): void {
  process.stdout.write(lines.map((line) => `${line}\n`).join(''));
}

interface GlossaryArgs {
  command: 'glossary';
  config?: string;
  configLoader?: (typeof LOADERS)[number];
  check: boolean;
}

interface SkillsArgs {
  command: 'skills';
  dest: string;
  check: boolean;
}

function parsed(argv: string[]): GlossaryArgs | SkillsArgs | null {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: 'string' },
        configLoader: { type: 'string' },
        dest: { type: 'string' },
        check: { type: 'boolean', default: false },
      },
    }));
  } catch {
    return null;
  }
  const command = positionals.join(' ');
  if (command === 'skills install') {
    if (values.config !== undefined || values.configLoader !== undefined) return null;
    return { command: 'skills', dest: values.dest ?? '.claude/skills', check: values.check };
  }
  const loader = values.configLoader;
  if (command !== 'glossary' || values.dest !== undefined) return null;
  if (loader !== undefined && !isLoader(loader)) return null;
  return {
    command: 'glossary',
    check: values.check,
    ...(values.config ? { config: values.config } : {}),
    ...(loader ? { configLoader: loader } : {}),
  };
}

function isLoader(value: string): value is (typeof LOADERS)[number] {
  return (LOADERS as readonly string[]).includes(value);
}
