// `npx given`: what Given.js does outside a test run, the same from either adapter's bin, so a
// project that installs both gets one command whichever bin its package manager links.
// `glossary` writes the module a run would. `skills install` mirrors the agent skills the adapters
// bundle into a project. `report`, `citations` and `delta` are pytest-given's commands, run as the
// release this one was tested with.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { messageOf, prefixed } from '../errors.ts';
import { relPath } from '../paths.ts';
import { runPytestGiven } from '../report/pytest-given.ts';
import { type Adapter, type CommandAdapter, glossary, installedAdapters } from './glossary.ts';
import { checkSkills, installSkills } from './skills.ts';

/** The adapter whose bin runs the command. */
export interface OwnAdapter {
  /** Its package name. */
  adapter: string;
  /** Its `command` entry. */
  command: CommandAdapter;
  /** The directory of the agent skills it bundles. */
  skills: string;
}

const PYTEST_GIVEN_COMMANDS = ['report', 'citations', 'delta'];

/** Runs `given` with `argv` in the working directory, where the runners find their configs too. */
export async function givenCommand(argv: string[], own: OwnAdapter): Promise<number> {
  try {
    // Before any parsing: the options are pytest-given's.
    if (PYTEST_GIVEN_COMMANDS.includes(argv[0] ?? '')) return runPytestGiven(argv);
    const cwd = process.cwd();
    // Before parsing too: each brings the options of `given glossary` that its runner's configs take.
    const adapters = await installedAdapters(own, cwd);
    const args = parsed(argv, adapters);
    if (!args) {
      process.stderr.write(usage(adapters));
      return 2;
    }
    if (args.command === 'skills') return skills(args, own.skills, cwd);
    const result = await glossary(args, adapters, cwd);
    if (result.stale.length > 0) {
      const shown = result.stale.join(' and ');
      process.stderr.write(`${prefixed(`${shown} is stale; run npx given glossary.`)}\n`);
      return 1;
    }
    print(result.lines.map(prefixed));
    return 0;
  } catch (error) {
    // Exit 1 means drift, so a config that fails to load must not exit with it.
    process.stderr.write(`${prefixed(messageOf(error))}\n`);
    return 2;
  }
}

function skills(args: SkillsArgs, bundled: string, cwd: string): number {
  const dest = resolve(cwd, args.dest);
  const show = (path: string) => relPath(cwd, path);
  if (!args.check) {
    print(installSkills(bundled, dest, show));
    return 0;
  }
  const findings = checkSkills(bundled, dest, show);
  print(findings.length > 0 ? findings : [`skills in sync: ${show(dest)}`]);
  return findings.length > 0 ? 1 : 0;
}

function print(lines: string[]): void {
  process.stdout.write(lines.map((line) => `${line}\n`).join(''));
}

function usage(adapters: Adapter[]): string {
  const options = Object.entries(runnerOptions(adapters))
    .map(([name, values]) => ` [--${name} <${values.join('|')}>]`)
    .join('');
  return (
    `Usage: given glossary [--config <file>]${options} [--check]\n` +
    '       given skills install [--dest <dir>] [--check]\n' +
    '       given <report|citations|delta> [<argument>...]\n'
  );
}

export interface GlossaryArgs {
  command: 'glossary';
  config?: string;
  /** The options given of those an adapter declares, by name. */
  runnerOptions: Record<string, string>;
  check: boolean;
}

interface SkillsArgs {
  command: 'skills';
  dest: string;
  check: boolean;
}

function parsed(argv: string[], adapters: Adapter[]): GlossaryArgs | SkillsArgs | null {
  const declared = runnerOptions(adapters);
  // Wider than parseArgs infers: the runners' options are known only at run time.
  let values: Record<string, string | boolean | undefined>;
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        ...Object.fromEntries(Object.keys(declared).map((name) => [name, { type: 'string' }])),
        config: { type: 'string' },
        dest: { type: 'string' },
        check: { type: 'boolean', default: false },
      },
    }));
  } catch {
    return null;
  }
  const text = (name: string) => {
    const value = values[name];
    return typeof value === 'string' ? value : undefined;
  };
  const [config, dest, check] = [text('config'), text('dest'), values.check === true];
  const given = Object.entries(declared).flatMap(([name, allowed]) => {
    const value = text(name);
    return value === undefined ? [] : [{ name, value, allowed }];
  });
  const command = positionals.join(' ');
  if (command === 'skills install') {
    if (config !== undefined || given.length > 0) return null;
    return { command: 'skills', dest: dest ?? '.claude/skills', check };
  }
  if (command !== 'glossary' || dest !== undefined) return null;
  if (given.some(({ value, allowed }) => !allowed.includes(value))) return null;
  return {
    command: 'glossary',
    check,
    ...(config ? { config } : {}),
    runnerOptions: Object.fromEntries(given.map(({ name, value }) => [name, value])),
  };
}

/** The options the adapters' runners take, each with its values. */
function runnerOptions(adapters: Adapter[]): Record<string, readonly string[]> {
  return Object.fromEntries(adapters.flatMap(({ command }) => Object.entries(command.options)));
}
