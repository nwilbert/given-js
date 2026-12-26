// The Vitest adapter's coverage gate: `pnpm coverage:vitest`. The runner and much of the reporter run
// only in the Vitest runs the adapter's tests start in their own process, so their coverage
// (packages/vitest/test/nested-coverage.ts) is merged with the tests' own before the threshold
// applies. There is no coverage run of the whole suite: it would not see those runs, and one that
// inlines Core loads a second copy of it into the worker, whose coverage V8 merges with the first
// by file.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { createCoverageMap } from '@vitest/istanbul-lib-coverage';
import type { CoverageMapData, Totals } from '@vitest/istanbul-lib-coverage';
import { create, createContext } from '@vitest/istanbul-lib-report';

// Of statements, functions and lines, as Core's gate (vitest.core.config.ts).
const THRESHOLD = 100;

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'coverage', 'vitest');
const workers = join(out, 'workers');
const nested = join(out, 'nested');

rmSync(out, { recursive: true, force: true });
mkdirSync(nested, { recursive: true });

const vitest = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);
const run = spawnSync(process.execPath, [vitest, 'run', '--config', 'vitest.vitest.config.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, GIVEN_NESTED_COVERAGE: nested },
});
if (run.status !== 0) process.exit(run.status ?? 1);

const map = createCoverageMap(readCoverage(join(workers, 'coverage-final.json')));
for (const name of readdirSync(nested)) {
  const file = join(nested, name, 'coverage-final.json');
  if (existsSync(file)) map.merge(readCoverage(file));
}
// The `given` bin's one line, which the packed test runs; its tests call Core's command.
map.filter((file) => file !== join(root, 'packages', 'vitest', 'src', 'bin.ts'));
writeFileSync(join(out, 'coverage-final.json'), JSON.stringify(map.toJSON()));
// As Vitest writes its own: coverage/vitest/index.html.
create('html').execute(createContext({ dir: out, coverageMap: map }));

const failing = report();
process.exit(failing ? 1 : 0);

function readCoverage(path: string): CoverageMapData {
  return JSON.parse(readFileSync(path, 'utf8')) as CoverageMapData;
}

/** Prints each file short of the threshold and the totals; whether the totals fall short. */
function report(): boolean {
  const totals = map.getCoverageSummary();
  const metrics = ['statements', 'functions', 'lines'] as const;
  console.log('\nVitest adapter coverage (statements, functions, lines):');
  for (const file of map.files().sort()) {
    const coverage = map.fileCoverageFor(file);
    const summary = coverage.toSummary();
    if (metrics.every((m) => pct(summary[m]) >= THRESHOLD)) continue;
    const shown = relative(root, file).split(sep).join('/');
    const pcts = metrics.map((m) => `${String(pct(summary[m]))}%`).join(', ');
    console.log(`  ${shown}: ${pcts}; lines ${coverage.getUncoveredLines().join(', ')}`);
  }
  const short = metrics.filter((m) => pct(totals[m]) < THRESHOLD);
  for (const m of metrics) {
    console.log(
      `  ${m}: ${String(pct(totals[m]))}% (${String(totals[m].covered)}/${String(totals[m].total)})`,
    );
  }
  if (short.length > 0) console.log(`Short of ${String(THRESHOLD)}%: ${short.join(', ')}.`);
  return short.length > 0;
}

/** A summary's percentage, an empty one's as 0, so that a run measuring nothing fails. */
function pct(totals: Totals): number {
  return typeof totals.pct === 'number' ? totals.pct : 0;
}
