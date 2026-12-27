// The pnpm that runs this process, which names itself in npm_execpath: the scripts and tests that
// run pnpm in turn use that one, whatever else is on the PATH.
import process from 'node:process';

/** The release age a pnpm-workspace.yaml holds installs to, in minutes. */
export function minimumReleaseAge(workspaceYaml: string): number {
  const minutes = /^minimumReleaseAge: (\d+)$/m.exec(workspaceYaml)?.[1];
  if (minutes === undefined) throw new Error('pnpm-workspace.yaml sets no minimumReleaseAge');
  return Number(minutes);
}

/** A pnpm-workspace.yaml's release age and the releases it excludes, as YAML for another one. */
export function releaseAgeSettings(workspaceYaml: string): string {
  const excluded = /^minimumReleaseAgeExclude:.*\n(?:[ -].*\n)*/m.exec(workspaceYaml)?.[0] ?? '';
  return `minimumReleaseAge: ${String(minimumReleaseAge(workspaceYaml))}\n${excluded}`;
}

/** The executable and arguments that run that pnpm with `args`; `run` says how to start this. */
export function pnpmCommand(args: string[], run: string): [string, string[]] {
  const pnpmPath = process.env.npm_execpath;
  if (!pnpmPath) throw new Error(`Run this through pnpm: ${run}`);
  // pnpm is either a script for Node or a standalone executable.
  return /\.[cm]?js$/.test(pnpmPath) ? [process.execPath, [pnpmPath, ...args]] : [pnpmPath, args];
}
