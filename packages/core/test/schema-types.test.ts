import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { driftMessage } from '../scripts/schema-drift.js';
import { GENERATED, SCHEMA, schemaTypes } from '../scripts/schema-types.js';
import { REPORT_SCHEMA_URL } from '../src/schema.ts';

describe("the report's types", () => {
  test(
    'are generated from the copied schema; pnpm schema:types regenerates them',
    { timeout: 30_000 },
    async () => {
      expect(readFileSync(GENERATED, 'utf8')).toBe(await schemaTypes());
    },
  );
});

describe('the drift check', () => {
  test('passes while the copy matches the published schema', () => {
    expect(driftMessage('{"a": 1}\n', '{"a": 1}\n', 'https://example.org/s.json')).toBeNull();
  });

  test('says how to update the copy once pytest-given publishes another', () => {
    expect(driftMessage('{"a": 2}\n', '{"a": 1}\n', 'https://example.org/s.json')).toBe(
      'The report schema published at https://example.org/s.json differs from packages/core/schema/report-v1.schema.json. Copy it over, run pnpm schema:types, and fix what the type checker reports.',
    );
  });
});

test("a report names the schema by the copy's $id", () => {
  const { $id } = JSON.parse(readFileSync(SCHEMA, 'utf8')) as { $id: string };
  expect(REPORT_SCHEMA_URL).toBe($id);
});
