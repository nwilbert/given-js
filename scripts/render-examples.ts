// Renders each example's golden report with pytest-given, and the committed self-report:
// `pnpm test:render`, run by CI's render job. pytest-given refuses reports the schema
// accepts (a slug or case ID repeated, among others), so rendering is the only check of those
// rules. Needs uv. `--html <dir>` is the docs build's: it runs each example and renders that run's
// report into the directory, since a golden report holds placeholders for the time, the commit,
// durations and versions. Its source links point at the commit the run reports, and its citations
// at the report's page on the site.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import { PYTEST_GIVEN_VERSION, pytestGiven } from './pytest-given.ts';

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
  // Its time, commit and durations are real, so the docs render it as committed, unlike an example's.
  reports.push(['self-report', join(repo, 'self-report', 'report.json')]);
  for (const [name, report] of reports) {
    if (report === null) continue;
    for (const format of ['md', 'html']) {
      const dir = format === 'html' ? html : out;
      const why = pytestGiven([
        'report',
        report,
        '--format',
        format,
        '-o',
        join(dir, `${name}.${format}`),
        '--source-link',
        sourceLink(name),
        '--report-url',
        `https://nwilbert.github.io/given-js/examples/${name}.html`,
      ]);
      if (why !== null) failures.push(`${name} (${format}): ${why}`);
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
  const config = readdirSync(dir).find((f) => /^(vitest|playwright)\.config\.[cm]?[jt]s$/.test(f));
  const path = relative(repo, join(dir, config ?? ''));
  const output = join(out, 'runs', name);
  const args = config?.startsWith('playwright.')
    ? [bin('playwright', '@playwright/test', 'cli.js'), 'test', '--output', join(out, 'results')]
    : [bin('vitest', 'vitest', 'vitest.mjs'), 'run', '--reporter=dot', '--configLoader', 'native'];
  args.push('--config', path);
  const result = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIVEN_OUTPUT: output,
      NO_COLOR: '1',
      // The runner's workers inherit it, too.
      NODE_OPTIONS: '--conditions=@given-js/source',
    },
  });
  const report = join(output, 'report.json');
  // The examples hold one failing scenario on purpose, so the runner exits with 1.
  if (result.status !== null && result.status <= 1 && existsSync(report)) return report;
  const why = result.error?.message ?? `${result.stdout}${result.stderr}`.trim();
  failures.push(`${name} (run): ${why}`);
  return null;
}

/**
 * Links each scenario to its line on GitHub, at the report's commit. An example's paths are
 * relative to its own folder, the self-report's to the repository's root.
 */
function sourceLink(name: string): string {
  const folder = name === 'self-report' ? '' : `examples/${name}/`;
  return `https://github.com/nwilbert/given-js/blob/{sha}/${folder}{relpath}#L{line}`;
}

/** A runner's CLI, as the adapter's package resolves it. */
function bin(adapter: string, runner: string, file: string): string {
  const require = createRequire(join(repo, 'packages', adapter, 'package.json'));
  return join(dirname(require.resolve(`${runner}/package.json`)), file);
}
