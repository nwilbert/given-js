import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GivenError } from '../errors.ts';

// From src/report/ and from dist/report/ alike, the package's pytest-given/ directory.
const SCRIPT = fileURLToPath(new URL('../../pytest-given/pytest-given.py', import.meta.url));

/**
 * Runs the pytest-given this release was tested with. uv checks every package against the hashes
 * in the script's lock, which `uvx` cannot, and runs no package's build code.
 */
export const LOCKED_PYTEST_GIVEN = ['uv', 'run', '--frozen', '--no-build', '--script', SCRIPT];

/**
 * The command that runs pytest-given: `PYTEST_GIVEN_COMMAND`, split on spaces outside quotes, or
 * the locked one. A backslash is no escape, so a quoted Windows path stays as written.
 */
export function pytestGivenCommand(): string[] {
  const configured = process.env.PYTEST_GIVEN_COMMAND?.trim();
  if (!configured) return LOCKED_PYTEST_GIVEN;
  return [...configured.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    ([, double, single, bare]) => double ?? single ?? bare ?? '',
  );
}

/** Runs pytest-given with `args` in this terminal, and returns its exit code. */
export function runPytestGiven(args: string[]): number {
  const [executable = '', ...leading] = pytestGivenCommand();
  const { error, status } = spawnSync(executable, [...leading, ...args], { stdio: 'inherit' });
  if (error) {
    const { reason, hint } = startFailure(executable, error) ?? { reason: error.message, hint: '' };
    throw new GivenError(`could not run pytest-given (${reason}). ${hint}`.trimEnd());
  }
  // Without a status, a signal killed it.
  return status ?? 1;
}

export interface StartFailure {
  reason: string;
  /** What to do about it, or empty. */
  hint: string;
}

/** Why `executable` did not start, from the error its spawn gave, or null if it did. */
export function startFailure(executable: string, error: unknown): StartFailure | null {
  const { code, message } = error as NodeJS.ErrnoException;
  if (code !== 'ENOENT' && code !== 'EINVAL') return null;
  if (/^uvx?$/.test(executable)) {
    return { reason: 'uv is not installed or not on the PATH', hint: UV_HINT };
  }
  return { reason: message, hint: process.platform === 'win32' ? WINDOWS_HINT : '' };
}

const UV_HINT =
  'Install it (https://docs.astral.sh/uv/getting-started/installation/), or name another command in PYTEST_GIVEN_COMMAND.';
// Node starts no .cmd or .bat file without a shell: spawning npx fails with ENOENT, npx.cmd with EINVAL.
const WINDOWS_HINT =
  'On Windows, a .cmd launcher such as npx runs through cmd: PYTEST_GIVEN_COMMAND="cmd /c npx pytest-given".';
