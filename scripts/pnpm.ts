// The pnpm that runs this process, which names itself in npm_execpath: the scripts and tests that
// run pnpm in turn use that one, whatever else is on the PATH.
import process from 'node:process';

/** The executable and arguments that run that pnpm with `args`; `run` says how to start this. */
export function pnpmCommand(args: string[], run: string): [string, string[]] {
  const pnpmPath = process.env.npm_execpath;
  if (!pnpmPath) throw new Error(`Run this through pnpm: ${run}`);
  // pnpm is either a script for Node or a standalone executable.
  return /\.[cm]?js$/.test(pnpmPath) ? [process.execPath, [pnpmPath, ...args]] : [pnpmPath, args];
}
