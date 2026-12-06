// Renders each example's golden report with pytest-given, and the self-report of a run of Given.js's
// own tests: `pnpm test:render`, run by CI's render job. pytest-given refuses reports the schema
// accepts (a slug or case ID repeated, among others), so rendering is the only check of those
// rules. Needs uv. `--html <dir>` is the docs build's: it runs each example and renders that run's
// report into the directory, since a golden report holds placeholders for the time, the commit,
// durations and versions.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import { runSelfReport } from './self-report.ts';

// Renovate keeps this pin current (renovate.json's custom manager), with the same one in Core's
// report/render.ts.
const PYTEST_GIVEN_VERSION = '0.7.1';
// pytest-given's dependencies as Core's render command resolves them: moved by hand, in both files.
const PYTEST_GIVEN_DEPENDENCIES_BEFORE = '2026-12-06T00:00:00Z';

const { values } = parseArgs({ options: { html: { type: 'string' } } });
const repo = fileURLToPath(new URL('..', import.meta.url));
const examples = join(repo, 'examples');
const out = mkdtempSync(join(tmpdir(), 'given-render-'));
const html = values.html === undefined ? out : resolve(values.html);
mkdirSync(html, { recursive: true });
const failures: string[] = [];
try {
  const reports: [string, string | null][] = readdirSync(examples)
    .sort()
    .filter((name) => existsSync(join(examples, name, 'report.json')))
    .map((name) => {
      const golden = join(examples, name, 'report.json');
      return [name, values.html === undefined ? golden : run(name, failures)];
    });
  const self = runSelfReport(join(out, 'runs', 'self-report'));
  if ('why' in self) failures.push(`self-report (run): ${self.why}`);
  reports.push(['self-report', 'report' in self ? self.report : null]);
  for (const [name, report] of reports) {
    if (report === null) continue;
    for (const format of ['md', 'html']) {
      const args = ['--quiet', '--exclude-newer', PYTEST_GIVEN_DEPENDENCIES_BEFORE];
      args.push('--exclude-newer-package', 'pytest-given=false');
      args.push(`pytest-given==${PYTEST_GIVEN_VERSION}`, 'report', report);
      const dir = format === 'html' ? html : out;
      args.push('--format', format, '-o', join(dir, `${name}.${format}`));
      const result = spawnSync('uvx', args, { encoding: 'utf8' });
      if (result.status === 0) continue;
      const why = result.error?.message ?? `${result.stdout}${result.stderr}`.trim();
      failures.push(`${name} (${format}): ${why}`);
    }
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
if (failures.length > 0) {
  console.error(`These examples did not render:\n\n${failures.join('\n\n')}`);
  process.exitCode = 1;
} else
  console.log(
    `pytest-given ${PYTEST_GIVEN_VERSION} renders every example's report and the self-report.`,
  );

/** Runs the example `name` as the e2e test does, and returns its report's path. */
function run(name: string, failures: string[]): string | null {
  const dir = join(examples, name);
  const config = readdirSync(dir).find((f) => /^vitest\.config\.[cm]?[jt]s$/.test(f)) ?? '';
  const output = join(out, 'runs', name);
  const args = ['--conditions=@given-js/source', vitestBin(), 'run', '--reporter=dot'];
  args.push('--config', relative(repo, join(dir, config)), '--configLoader', 'native');
  const result = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIVEN_OUTPUT: output, NO_COLOR: '1' },
  });
  const report = join(output, 'report.json');
  // The examples hold one failing scenario on purpose, so Vitest exits with 1.
  if (result.status !== null && result.status <= 1 && existsSync(report)) return report;
  const why = result.error?.message ?? `${result.stdout}${result.stderr}`.trim();
  failures.push(`${name} (run): ${why}`);
  return null;
}

function vitestBin(): string {
  const require = createRequire(join(repo, 'packages', 'vitest', 'package.json'));
  return join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
}
