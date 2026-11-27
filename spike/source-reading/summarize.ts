// Prints, per mode and mapping method, how many call sites were located correctly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collect } from './probe.ts';

const here = import.meta.dirname;
const expected = new Map<string, { line: number; holes: string[] }[]>();
for (const name of ['cases', 'cases-other'].flatMap((d) => readdirSync(join(here, d)).filter((n) => /.(ts|js)$/.test(n)).map((n) => join(d, n)))) {
  const source = readFileSync(join(here, name), 'utf8');
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === '\n') lineStarts.push(i + 1);
  for (const node of collect(name, source)) {
    if (node.kind !== 'tag') continue;
    const key = node.quasis.join('${}');
    const line = lineStarts.findLastIndex((s) => s <= node.start) + 1;
    expected.set(key, [...(expected.get(key) ?? []), { line, holes: node.holes }]);
  }
}

const only = process.argv[2];
for (const file of readdirSync(join(here, 'out'))) {
  if (only && file !== `${only}.jsonl`) continue;
  const records = readFileSync(join(here, 'out', file), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const tally: Record<string, { ok: number; wrong: string[] }> = {};
  for (const r of records) {
    for (const [method, loc] of Object.entries(r.located as Record<string, unknown>)) {
      const t = (tally[method] ??= { ok: 0, wrong: [] });
      if (r.kind === 'call') {
        if (typeof loc === 'object' && loc && 'title' in loc) t.ok++;
        else t.wrong.push(`${r.text}: ${JSON.stringify(loc)}`);
        continue;
      }
      const options = expected.get(r.text) ?? [];
      const want = options.length > 1 ? options.find((o) => o.holes[0] === r.values[0]) : options[0];
      const got = loc as { line?: number; rawMatches?: boolean } | string | undefined;
      if (typeof got === 'object' && got.line === want?.line && got.rawMatches) t.ok++;
      else t.wrong.push(`${r.text} (want line ${String(want?.line)}): ${JSON.stringify(got)} from ${JSON.stringify(r.candidates[method])}`);
    }
  }
  const first = records[0];
  console.log(`\n== ${file}: ${String(records.length)} calls, sourceMapsEnabled=${String(first.sourceMapsEnabled)}, prepareStackTrace installed=${String(first.prepareStackTraceInstalled)}`);
  for (const [method, t] of Object.entries(tally)) {
    console.log(`  ${method}: ${String(t.ok)}/${String(records.length)}`);
    for (const w of t.wrong.slice(0, process.env.ALL ? 99 : 4)) console.log(`    ✗ ${w}`);
  }
  const titles = records.filter((r) => r.kind === 'call').map((r) => `${r.text} → ${JSON.stringify(Object.values(r.located).find((l) => typeof l === "object" && l)?.title)}`);
  console.log(`  titles: ${[...new Set(titles)].join(' | ')}`);
}
