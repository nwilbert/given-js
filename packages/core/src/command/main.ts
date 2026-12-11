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
import { type CommandAdapter, CONFIG_LOADERS, type ConfigLoader, glossary } from './glossary.ts';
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

const USAGE =
  'Usage: given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]\n' +
  '       given skills install [--dest <dir>] [--check]\n' +
  '       given <report|citations|delta> [<argument>...]\n';
const PYTEST_GIVEN_COMMANDS = ['report', 'citations', 'delta'];

/** Runs `given` with `argv` in the working directory, where the runners find their configs too. */
export async function givenCommand(argv: string[], own: OwnAdapter): Promise<number> {
  try {
    // Before any parsing: the options are pytest-given's.
    if (PYTEST_GIVEN_COMMANDS.includes(argv[0] ?? '')) return runPytestGiven(argv);
    const cwd = process.cwd();
    const args = parsed(argv);
    if (!args) {
      process.stderr.write(USAGE);
      return 2;
    }
    if (args.command === 'skills') return skills(args, own.skills, cwd);
    const result = await glossary(args, own, cwd);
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

export interface GlossaryArgs {
  command: 'glossary';
  config?: string;
  configLoader?: ConfigLoader;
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

function isLoader(value: string): value is ConfigLoader {
  return (CONFIG_LOADERS as readonly string[]).includes(value);
}
