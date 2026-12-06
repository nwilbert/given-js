// Renders each example's golden report with pytest-given: `pnpm test:render`, run by CI's render
// job. pytest-given refuses reports the schema accepts (a slug or case ID repeated, among others),
// so rendering is the only check of those rules. Needs uv. `--html <dir>` keeps the HTML reports
// there, which the docs build serves on the examples page.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';

// Renovate keeps this pin current (renovate.json's custom manager), with the same one in Core's
// report/render.ts.
const PYTEST_GIVEN_VERSION = '0.7.1';
// pytest-given's dependencies as Core's render command resolves them: moved by hand, in both files.
const PYTEST_GIVEN_DEPENDENCIES_BEFORE = '2026-12-06T00:00:00Z';

const { values } = parseArgs({ options: { html: { type: 'string' } } });
const examples = fileURLToPath(new URL('../examples', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'given-render-'));
const html = values.html === undefined ? out : resolve(values.html);
mkdirSync(html, { recursive: true });
const failures: string[] = [];
try {
  for (const name of readdirSync(examples).sort()) {
    const report = join(examples, name, 'report.json');
    if (!existsSync(report)) continue;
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
  console.error(
    `pytest-given ${PYTEST_GIVEN_VERSION} refused these reports:\n\n${failures.join('\n\n')}`,
  );
  process.exitCode = 1;
} else console.log(`pytest-given ${PYTEST_GIVEN_VERSION} renders every example's report.`);
