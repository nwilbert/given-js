// Fails when pytest-given publishes a report schema other than the copy in schema/:
// `pnpm schema:drift`, run weekly by .github/workflows/schema.yml. JavaScript, so that Node.js 22.12
// runs it without a flag.
import { readFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const COPY = 'packages/core/schema/report-v1.schema.json';

/**
 * Null while the published schema and the copy are the same text, else what to do.
 *
 * @param {string} published
 * @param {string} copy
 * @param {string} url
 */
export function driftMessage(published, copy, url) {
  if (published === copy) return null;
  return (
    `The report schema published at ${url} differs from ${COPY}. ` +
    'Copy it over, run pnpm schema:types, and fix what the type checker reports.'
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const copy = readFileSync(new URL('../schema/report-v1.schema.json', import.meta.url), 'utf8');
  /** @type {unknown} */
  const schema = JSON.parse(copy);
  const url = /** @type {{ $id: string }} */ (schema).$id;
  const response = await globalThis.fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
  const message = driftMessage(await response.text(), copy, url);
  if (message) {
    console.error(message);
    process.exitCode = 1;
  } else console.log(`The copy matches ${url}.`);
}
