import { describe, expect, test } from 'vitest';
import type { LintFinding } from '../src/lint/catalog.ts';
import { lintSummary } from '../src/lint/summary.ts';

const missing: LintFinding = {
  rule: 'missing-phase',
  severity: 'warn',
  subject: 'test/kiosk.test.ts > buys a coffee',
  location: { relpath: 'test/kiosk.test.ts', line: 4 },
  message: 'missing: When',
};
const stale: LintFinding = {
  rule: 'stale-ignore',
  severity: 'error',
  subject: 'dead-term: legacy-*',
  location: null,
  message: 'suppressed no finding',
};

describe('lintSummary', () => {
  test('a run without findings says so', () => {
    expect(lintSummary([])).toEqual({
      title: 'narration lint (no findings)',
      rows: [],
      errors: 0,
    });
  });

  test('counts the findings and errors, one row each, padded to the widest', () => {
    expect(lintSummary([missing, stale])).toEqual({
      title: 'narration lint (2 findings, 1 error)',
      rows: [
        'WARN  missing-phase  test/kiosk.test.ts > buys a coffee  missing: When (kiosk.test.ts:4)',
        'ERROR stale-ignore   dead-term: legacy-*                 suppressed no finding',
      ],
      errors: 1,
    });
  });

  test('one finding and two errors read so', () => {
    expect(lintSummary([missing]).title).toBe('narration lint (1 finding, 0 errors)');
    expect(lintSummary([stale, stale]).title).toBe('narration lint (2 findings, 2 errors)');
  });
});
