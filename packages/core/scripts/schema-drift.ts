// Fails when pytest-given publishes a report schema other than the copy in schema/:
// `pnpm schema:drift`, run weekly by .github/workflows/schema.yml.
import { readFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const COPY = 'packages/core/schema/report-v1.schema.json';

/** Null while the published schema and the copy are the same text, else what to do. */
export function driftMessage(published: string, copy: string, url: string): string | null {
  if (published === copy) return null;
  return (
    `The report schema published at ${url} differs from ${COPY}. ` +
    'Copy it over, run pnpm schema:types, and fix what the type checker reports.'
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const copy = readFileSync(new URL('../schema/report-v1.schema.json', import.meta.url), 'utf8');
  const url = (JSON.parse(copy) as { $id: string }).$id;
  const response = await globalThis.fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
  const message = driftMessage(await response.text(), copy, url);
  if (message) {
    console.error(message);
    process.exitCode = 1;
  } else console.log(`The copy matches ${url}.`);
}
