import { describe, expect, test } from 'vitest';
import { REPORT_SCHEMA_URL, type Report } from '../src/schema.ts';
import { validateReport } from '../../../test/validate.ts';

function minimalReport(slug: string): Report {
  return {
    $schema: REPORT_SCHEMA_URL,
    metadata: {
      project: 'demo',
      timestamp: '2026-11-28T00:00:00.000Z',
      tools: [{ role: 'runner', name: 'vitest', version: '5.1.2' }],
      commit_sha: null,
      title: null,
      report_url: null,
      kind: 'report',
      schema_version: 1,
    },
    scenarios: [
      {
        id: 'a.test.ts > t',
        narration: { text: 't', parts: [] },
        suite: ['a.test.ts'],
        case_identity: null,
        slug,
        tags: [],
        status: 'passed',
        duration_ms: 0,
        steps: [],
        parameters: null,
        error: null,
        reason: null,
        source: null,
        story_ids: [],
        pins: null,
      },
    ],
    glossary: null,
    stories: [],
  };
}

describe('the report schema', () => {
  test('accepts a minimal report', () => {
    expect(validateReport(minimalReport('a/t'))).toEqual([]);
  });

  test('refuses a slug with whitespace', () => {
    expect(validateReport(minimalReport('a b'))).not.toEqual([]);
  });
});
