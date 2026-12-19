// The self-report: Given.js's own tests narrated in GLOSSARY.md's vocabulary, as pytest-given's
// self-report narrates its own. `pnpm self-report` writes report.json and report.md into
// self-report/, both committed, and report.html beside them. The Markdown leaves out each
// scenario's line, so a pull request's diff of it shows only how the narration changed.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { pytestGiven } from './pytest-given.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));

const why = writeSelfReport(join(repo, 'self-report'));
if (why === null) console.log('The self-report is in self-report/.');
else {
  console.error(`The self-report was not written:\n\n${why}`);
  process.exitCode = 1;
}

/** Writes the self-report into `dir`: why it failed, or null. */
function writeSelfReport(dir: string): string | null {
  const run = mkdtempSync(join(tmpdir(), 'given-self-report-'));
  try {
    const result = runSelfReport(run);
    if ('why' in result) return result.why;
    for (const line of result.lint) console.log(line);
    mkdirSync(dir, { recursive: true });
    const json = join(dir, 'report.json');
    copyFileSync(result.report, json);
    return (
      pytestGiven(['report', json, '--format', 'md', '--no-lines', '-o', join(dir, 'report.md')]) ??
      pytestGiven(['report', json, '--format', 'html', '-o', join(dir, 'report.html')])
    );
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
}

/** Runs the narrated project into `dir`: the report's path, or why there is none. */
function runSelfReport(dir: string): { report: string; lint: string[] } | { why: string } {
  const vitest = join(
    dirname(createRequire(join(repo, 'package.json')).resolve('vitest/package.json')),
    'vitest.mjs',
  );
  const args = ['--conditions=@given-js/source', vitest, 'run', '--reporter=dot'];
  args.push('--configLoader', 'native', '--project', 'narrated');
  const result = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIVEN_SELF_REPORT: dir, NO_COLOR: '1' },
  });
  const report = join(dir, 'narrated', 'report.json');
  if (result.status === 0 && existsSync(report))
    return { report, lint: lintSummary(result.stdout) };
  return { why: result.error?.message ?? `${result.stdout}${result.stderr}`.trim() };
}

/** The narration lint's summary in the run's output: its title and a row per finding. */
function lintSummary(stdout: string): string[] {
  const lines = stdout.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith('Given.js: narration lint'));
  if (start < 0) return [];
  const rows = lines.slice(start + 1);
  const end = rows.findIndex((line) => !/^(WARN |ERROR)/.test(line));
  return [lines[start] ?? '', ...(end < 0 ? rows : rows.slice(0, end))];
}
