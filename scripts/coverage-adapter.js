// The adapter's coverage gate: `pnpm coverage:adapter`. The runner and much of the reporter run
// only in the Vitest runs the adapter's tests start in their own process, and the `given` command
// only in a subprocess, so their coverage (packages/vitest/test/nested-coverage.ts) is merged with
// the tests' own before the threshold applies. JavaScript, so that Node.js 22.12 runs it without
// a flag.
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { createCoverageMap } from '@vitest/istanbul-lib-coverage';
import convert from 'ast-v8-to-istanbul';
import { parseSync } from 'oxc-parser';

/** @typedef {import('@vitest/istanbul-lib-coverage').CoverageMapData} CoverageMapData */
/** @typedef {import('@vitest/istanbul-lib-coverage').Totals} Totals */
/** @typedef {import('node:inspector').Profiler.ScriptCoverage} ScriptCoverage */

// Of statements, functions and lines, as Core's gate (vitest.core.config.ts).
const THRESHOLD = 100;

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'coverage', 'adapter');
const workers = join(out, 'workers');
const nested = join(out, 'nested');
const cli = join(out, 'cli');

rmSync(out, { recursive: true, force: true });
mkdirSync(nested, { recursive: true });
mkdirSync(cli, { recursive: true });

const vitest = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);
const run = spawnSync(process.execPath, [vitest, 'run', '--config', 'vitest.adapter.config.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, GIVEN_NESTED_COVERAGE: nested, GIVEN_CLI_COVERAGE: cli },
});
if (run.status !== 0) process.exit(run.status ?? 1);

const map = createCoverageMap(
  /** @type {CoverageMapData} */ (readJson(join(workers, 'coverage-final.json'))),
);
for (const name of readdirSync(nested)) {
  const file = join(nested, name, 'coverage-final.json');
  if (existsSync(file)) map.merge(/** @type {CoverageMapData} */ (readJson(file)));
}
// A file no Vitest run loaded, such as the `given` command's, takes the subprocesses' coverage
// whole: merged, two maps of one file would count some statements twice.
const unloaded = new Set(map.files().filter((file) => !loaded(file)));
const fromCli = await cliCoverage(unloaded);
map.filter((file) => !fromCli.files().includes(file));
map.merge(fromCli);
writeFileSync(join(out, 'coverage-final.json'), JSON.stringify(map.toJSON()));

const failing = report();
process.exit(failing ? 1 : 0);

/** @param {string} path */
function readJson(path) {
  return /** @type {unknown} */ (JSON.parse(readFileSync(path, 'utf8')));
}

/** @param {string} file */
function loaded(file) {
  const coverage = map.fileCoverageFor(file);
  return Object.values(coverage.s).some((hits) => hits > 0);
}

/**
 * The raw V8 coverage Node wrote for each `given` run, of the files in `files`.
 * @param {Set<string>} files
 */
async function cliCoverage(files) {
  const coverage = createCoverageMap();
  for (const name of readdirSync(cli)) {
    const { result } = /** @type {{ result: ScriptCoverage[] }} */ (readJson(join(cli, name)));
    for (const script of result) {
      if (!script.url.startsWith('file:')) continue;
      const file = fileURLToPath(script.url);
      if (!files.has(file)) continue;
      // Node strips types in place, so the source's offsets are the ones V8 counted.
      const code = readFileSync(file, 'utf8');
      const { program } = parseSync(file, code);
      const converted = await convert({ code, ast: program, coverage: script });
      coverage.merge(/** @type {CoverageMapData} */ (/** @type {unknown} */ (converted)));
    }
  }
  return coverage;
}

/** Prints each file short of the threshold and the totals; whether the totals fall short. */
function report() {
  const totals = map.getCoverageSummary();
  const metrics = /** @type {const} */ (['statements', 'functions', 'lines']);
  console.log('\nAdapter coverage (statements, functions, lines):');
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

/**
 * A summary's percentage, an empty one's as 0, so that a run measuring nothing fails.
 * @param {Totals} totals
 */
function pct(totals) {
  return typeof totals.pct === 'number' ? totals.pct : 0;
}
