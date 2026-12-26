// Runs the `given` command in this process, as pytest-given's CLI tests do with monkeypatch.chdir
// and capsys: for the tests of Core and of each adapter's bin.
import { vi } from 'vitest';
import type { OwnAdapter } from '../packages/core/src/command/adapters.ts';
import { givenCommand } from '../packages/core/src/command/main.ts';
import type { Exit } from './golden.ts';

/** Runs `given` with `args` in `cwd`, as the bin of the adapter `own` describes does. */
export async function runGiven(cwd: string, args: string[], own: OwnAdapter): Promise<Exit> {
  const exit = { code: -1, stdout: '', stderr: '' };
  const capture = (stream: 'stdout' | 'stderr') =>
    vi.spyOn(process[stream], 'write').mockImplementation((chunk: string | Uint8Array) => {
      exit[stream] += String(chunk);
      return true;
    });
  const spies = [capture('stdout'), capture('stderr')];
  const previous = process.cwd();
  process.chdir(cwd);
  try {
    exit.code = await givenCommand(args, own);
    return exit;
  } finally {
    process.chdir(previous);
    for (const spy of spies) spy.mockRestore();
  }
}
