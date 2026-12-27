import { describe, expect, test } from 'vitest';
import { REPORT_SCHEMA_URL, type ParameterTable, type Report } from '../src/schema.ts';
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

/** A minimal report whose scenario has a table of these param columns and cases. */
function tableReport(columnIds: string[], caseIds: string[]): Report {
  const report = minimalReport('a');
  const parameters: ParameterTable = {
    columns: columnIds.map((id) => ({ id, name: id, kind: 'param' })),
    cases: caseIds.map((id) => ({
      id,
      node_id: `a.test.ts > t [${id}]`,
      values: columnIds.map(() => 'x'),
      status: 'passed',
      error: null,
      custom_id: false,
      reason: null,
    })),
  };
  return { ...report, scenarios: report.scenarios.map((s) => ({ ...s, parameters })) };
}

/** A minimal report whose glossary defines one term by `text`, in these literal parts. */
function definedReport(text: string, parts: string[]): Report {
  return {
    ...minimalReport('a'),
    glossary: {
      terms: [
        {
          id: 'guest',
          canonical: 'Guest',
          kind: null,
          definition: { text, parts: parts.map((value) => ({ value })) },
          avoid: [],
          section: null,
          source: null,
        },
      ],
    },
  };
}

// What pytest-given's reader refuses beyond the schema: its model/documents.py and model/schema.py.
describe('a report the schema accepts', () => {
  const [scenario] = minimalReport('a').scenarios;
  const twice = (second: object): unknown => ({
    ...minimalReport('a'),
    scenarios: [scenario, { ...scenario, ...second }],
  });

  test('passes with a parameter table and a definition', () => {
    expect(validateReport(tableReport(['x', 'y'], ['1', '2']))).toEqual([]);
    expect(validateReport(definedReport('Who stays.', ['Who ', 'stays.']))).toEqual([]);
  });

  test.for<[string, unknown, string]>([
    ['a shared slug', twice({ id: 'other' }), "slug 'a' is shared by more than one scenario"],
    [
      'a shared scenario ID',
      twice({ slug: 'b' }),
      "scenario identity 'a.test.ts > t' is shared by more than one scenario",
    ],
    [
      'a per-case scenario whose node ID is a scenario ID',
      twice({ slug: 'b', id: 'other', case_identity: { id: '1', node_id: 'a.test.ts > t' } }),
      "scenario identity 'a.test.ts > t' is shared by more than one scenario",
    ],
    [
      'a repeated case ID',
      tableReport(['x'], ['1', '1']),
      "a.test.ts > t: case ID '1' repeats in the parameter table",
    ],
    [
      'a repeated column ID',
      tableReport(['x', 'x'], ['1']),
      "a.test.ts > t: column ID 'x' repeats in the parameter table",
    ],
    [
      'a param column with a generated one’s ID',
      tableReport(['derived:0'], ['1']),
      "a.test.ts > t: param column ID 'derived:0' takes a prefix reserved for generated columns",
    ],
    [
      'a definition its parts do not spell',
      definedReport('Who stays.', ['Who']),
      "term 'guest': the definition's parts spell 'Who', not 'Who stays.'",
    ],
  ])('is refused for %s', ([, report, problem]) => {
    expect(validateReport(report)).toEqual([problem]);
  });
});
