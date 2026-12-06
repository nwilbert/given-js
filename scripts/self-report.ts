// The self-report: Given.js's own tests narrated in GLOSSARY.md's vocabulary, as pytest-given's
// self-report narrates its own. `pnpm self-report [dir]` writes report.json, report.md and
// report.html into <dir>/narrated/, self-report/ by default. The docs build runs it beside the
// examples (scripts/render-examples.ts).
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));

/** Runs the narrated project into `dir`: the report's path, or why there is none. */
export function runSelfReport(
  dir: string,
  formats: string[] = [],
): { report: string } | { why: string } {
  const vitest = join(
    dirname(createRequire(join(repo, 'package.json')).resolve('vitest/package.json')),
    'vitest.mjs',
  );
  const args = ['--conditions=@given-js/source', vitest, 'run', '--reporter=dot'];
  args.push('--configLoader', 'native', '--project', 'narrated');
  const result = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIVEN_SELF_REPORT: dir,
      GIVEN_SELF_REPORT_FORMATS: formats.join(','),
      NO_COLOR: '1',
    },
  });
  const report = join(dir, 'narrated', 'report.json');
  if (result.status === 0 && existsSync(report)) return { report };
  return { why: result.error?.message ?? `${result.stdout}${result.stderr}`.trim() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? join(repo, 'self-report'));
  const result = runSelfReport(dir, ['md', 'html']);
  if ('why' in result) {
    console.error(`The self-report was not written:\n\n${result.why}`);
    process.exitCode = 1;
  } else console.log(`The self-report is in ${dirname(result.report)}.`);
}
