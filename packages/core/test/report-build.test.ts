import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { CapturedCase, TitlePiece } from '../src/capture.ts';
import type { RunnerError, ScenarioResult } from '../src/capture.ts';
import { type BuildContext, buildReport } from '../src/report/build.ts';
import { toErrorInfo } from '../src/report/errors.ts';
import {
  context as groupingContext,
  substitution,
  literal,
  root,
  step,
} from './grouping-support.ts';
import { validateReport } from './validate.ts';

const file = join(root, 'tests', 'coffee.test.ts');

const context: BuildContext = {
  ...groupingContext,
  tools: [{ role: 'runner', name: 'vitest', version: '5.1.2' }],
};

const recorded: CapturedCase = {
  steps: [
    step('when', [literal('I buy a coffee')], {
      attachments: [{ label: 'State', content: '{}', contentType: 'json' }],
    }),
    step('then', [literal('I pay '), substitution('2', 'euros'), literal(' €')]),
  ],
  unread: [],
};

function result(overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    file,
    describes: ['Coffee machine'],
    title: 'Buying a coffee',
    meta: {
      scenarioId: 's1',
      tags: ['checkout'],
      groupCases: true,
      title: 'Buying a coffee',
      titlePieces: null,
      site: { file, line: 7, column: 40 },
      rowKeys: null,
    },
    row: null,
    status: 'passed',
    reason: null,
    error: null,
    further: [],
    durationMs: 12.4,
    recorded,
    ...overrides,
  };
}

function caseResult(
  index: number,
  cells: Record<string, string | boolean>,
  customId: string | null,
) {
  return result({
    title: `Paying ${String(cells.euros)}`,
    meta: {
      ...result().meta,
      scenarioId: 'pay',
      groupCases: false,
      title: 'Paying $euros',
      rowKeys: Object.keys(cells),
    },
    row: { cells, customId, index },
  });
}

describe('buildReport', () => {
  test("nests a helper's steps under its step", () => {
    const nested: CapturedCase = {
      steps: [
        step('when', [literal('I pay twice')], {
          children: [step('when', [literal('I pay 1 €')])],
        }),
      ],
      unread: [],
    };
    const { report } = buildReport([result({ recorded: nested })], context);
    expect(report.scenarios[0]?.steps[0]?.children.map((s) => s.narration.text)).toEqual([
      'I pay 1 €',
    ]);
    expect(validateReport(report)).toEqual([]);
  });

  test('builds a plain scenario', () => {
    const { report } = buildReport([result()], context);
    expect(report.scenarios[0]).toEqual({
      id: 'tests/coffee.test.ts > Coffee machine > Buying a coffee',
      narration: { text: 'Buying a coffee', parts: [] },
      suite: ['tests', 'coffee.test.ts', 'Coffee machine'],
      case_identity: null,
      slug: 'coffee/buying-a-coffee',
      tags: ['checkout'],
      status: 'passed',
      duration_ms: 12,
      steps: [
        {
          phase: 'when',
          narration: { text: 'I buy a coffee', parts: [] },
          children: [],
          attachments: [{ label: 'State', content: '{}', content_type: 'json' }],
          pins: null,
          fixture_name: null,
        },
        {
          phase: 'then',
          narration: {
            text: 'I pay 2 €',
            parts: [{ value: 'I pay ' }, { rendered: '2' }, { value: ' €' }],
          },
          children: [],
          attachments: [],
          pins: null,
          fixture_name: null,
        },
      ],
      parameters: null,
      error: null,
      reason: null,
      source: { relpath: 'tests/coffee.test.ts', line: 7 },
      story_ids: [],
      pins: null,
    });
    expect(validateReport(report)).toEqual([]);
  });

  test('fills the metadata', () => {
    const { report } = buildReport([result()], context);
    expect(report.metadata).toEqual({
      project: 'coffee',
      timestamp: '2026-11-28T00:00:00.000Z',
      tools: [{ role: 'runner', name: 'vitest', version: '5.1.2' }],
      commit_sha: null,
      title: null,
      report_url: null,
      kind: 'report',
      schema_version: 1,
    });
  });

  test('a title declared twice in one block gets (2), with a warning', scenario(), () => {
    Given`two ${Gj.Scenario.l.s} declared with the ${Gj['Scenario title'].l} "Buying a coffee" in one ${Gj.Block.l}`;
    const twice = [result(), result({ meta: { ...result().meta, scenarioId: 's2' } })];
    When`the ${Gj.Report.l} is built`;
    const { report, warnings } = buildReport(twice, context);
    Then`the later one reports as "Buying a coffee (2)"`;
    Then`the run warns about the repeat`;
    expect(report.scenarios.map((s) => s.id)).toEqual([
      'tests/coffee.test.ts > Coffee machine > Buying a coffee',
      'tests/coffee.test.ts > Coffee machine > Buying a coffee (2)',
    ]);
    expect(report.scenarios[1]?.narration.text).toBe('Buying a coffee (2)');
    expect(warnings.join('\n')).toContain('Buying a coffee');
    expect(validateReport(report)).toEqual([]);
  });

  test('reports each test.for case as a per-case scenario', () => {
    const { report } = buildReport(
      [
        caseResult(0, { euros: '1', served: false }, 'a-euro-short'),
        caseResult(1, { euros: '2', served: true }, null),
        caseResult(2, { euros: '2', served: true }, null),
      ],
      context,
    );
    expect(report.scenarios.map((s) => [s.id, s.narration.text, s.case_identity, s.slug])).toEqual([
      [
        'tests/coffee.test.ts > Coffee machine > Paying $euros',
        'Paying 1',
        {
          id: 'a-euro-short',
          node_id: 'tests/coffee.test.ts > Coffee machine > Paying 1 [a-euro-short]',
        },
        'coffee/paying-euros[a-euro-short]',
      ],
      [
        'tests/coffee.test.ts > Coffee machine > Paying $euros',
        'Paying 2',
        { id: '2, true', node_id: 'tests/coffee.test.ts > Coffee machine > Paying 2 [2, true]' },
        'coffee/paying-euros[2,-true]',
      ],
      [
        'tests/coffee.test.ts > Coffee machine > Paying $euros',
        'Paying 2',
        {
          id: '2, true (2)',
          node_id: 'tests/coffee.test.ts > Coffee machine > Paying 2 [2, true (2)]',
        },
        'coffee/paying-euros[2,-true-(2)]',
      ],
    ]);
    expect(validateReport(report)).toEqual([]);
  });

  test('folds titles to slugs keeping letters of every script', () => {
    const { report } = buildReport(
      [
        result({ meta: { ...result().meta, title: 'Zahlen für Kaffee' } }),
        result({
          meta: { ...result().meta, scenarioId: 's2', title: 'コーヒーを 買う' },
        }),
      ],
      context,
    );
    expect(report.scenarios.map((s) => s.slug)).toEqual([
      'coffee/zahlen-für-kaffee',
      'coffee/コーヒーを-買う',
    ]);
    expect(validateReport(report)).toEqual([]);
  });
});

describe('toErrorInfo', () => {
  const machine = join(root, 'machine.ts');

  test('keeps a relative frame path as it is, internal under node_modules', () => {
    const info = toErrorInfo(
      {
        name: 'Error',
        message: 'x',
        diff: null,
        frames: [
          { file: 'src/brew.ts', line: 1, column: 1, func: 'brew' },
          { file: 'node_modules/lib/index.js', line: 1, column: 1, func: 'run' },
        ],
        cause: null,
      },
      [],
      { root, internalPaths: [], sources: new Map() },
    );
    expect(info.frames.map((f) => [f.path, f.is_internal])).toEqual([
      ['node_modules/lib/index.js', true],
      ['src/brew.ts', false],
    ]);
  });

  test('builds frames outermost first, relative to the root, with their source line', () => {
    const info = toErrorInfo(
      {
        name: 'AssertionError',
        message: 'expected 9 to be 10',
        diff: '- Expected\n+ Received\n\n- 10\n+ 9',
        frames: [
          { file: machine, line: 2, column: 9, func: 'brew' },
          { file: join(root, 'node_modules', 'lib', 'index.js'), line: 1, column: 1, func: 'run' },
          { file: 'node:internal/process', line: 3, column: 1, func: 'tick' },
        ],
        cause: null,
      },
      [],
      { root, internalPaths: [], sources: new Map() },
    );
    expect(info).toEqual({
      message: 'expected 9 to be 10',
      frames: [
        { path: 'node:internal/process', line: 3, func: 'tick', code: '', is_internal: true },
        { path: 'node_modules/lib/index.js', line: 1, func: 'run', code: '', is_internal: true },
        {
          path: 'machine.ts',
          line: 2,
          func: 'brew',
          code: "  throw new Error('no water');",
          is_internal: false,
        },
      ],
      error_tail: 'AssertionError: expected 9 to be 10\n\n- Expected\n+ Received\n\n- 10\n+ 9',
      causes: [],
      further: [],
    });
  });

  test('shows a frame under node_modules from its last node_modules segment', () => {
    const outside = join(
      root,
      '..',
      '..',
      'node_modules',
      '.pnpm',
      'vitest@5.1.2_abc',
      'node_modules',
      'vitest',
      'dist',
      'run.js',
    );
    const info = toErrorInfo(
      {
        name: 'Error',
        message: 'x',
        diff: null,
        frames: [{ file: outside, line: 1, column: 1, func: 'run' }],
        cause: null,
      },
      [],
      { root, internalPaths: [], sources: new Map() },
    );
    expect(info.frames[0]?.path).toBe('node_modules/vitest/dist/run.js');
  });

  test('marks frames under an internal path', () => {
    const info = toErrorInfo(
      {
        name: 'Error',
        message: 'x',
        diff: null,
        frames: [{ file: machine, line: 2, column: 9, func: 'brew' }],
        cause: null,
      },
      [],
      { root, internalPaths: [root], sources: new Map() },
    );
    expect(info.frames[0]?.is_internal).toBe(true);
  });

  test('keeps a project frame whose path names @given-js', () => {
    const file = join(root, 'docs', '@given-js', 'demo.test.ts');
    const info = toErrorInfo(
      {
        name: 'Error',
        message: 'x',
        diff: null,
        frames: [{ file, line: 1, column: 1, func: 'demo' }],
        cause: null,
      },
      [],
      { root, internalPaths: [], sources: new Map() },
    );
    expect(info.frames[0]).toMatchObject({
      path: 'docs/@given-js/demo.test.ts',
      is_internal: false,
    });
  });

  test('lists causes root first, and further errors after the first', () => {
    const cause = { name: 'Error', message: 'disk full', frames: [], diff: null, cause: null };
    const info = toErrorInfo(
      {
        name: 'Error',
        message: 'save failed',
        frames: [],
        diff: null,
        cause: { name: 'Error', message: 'write failed', frames: [], diff: null, cause },
      },
      [{ name: 'AssertionError', message: 'second', frames: [], diff: null, cause: null }],
      { root, internalPaths: [], sources: new Map() },
    );
    expect(info.causes.map((c) => c.error_tail)).toEqual([
      'Error: disk full',
      'Error: write failed',
    ]);
    expect(info.causes[0]?.connector).toBe('The error above caused the one below.');
    expect(info.further.map((f) => [f.message, f.further])).toEqual([['second', []]]);
  });

  test('ends a chain of causes that leads back into itself', () => {
    const inner: RunnerError = {
      name: 'Error',
      message: 'retry',
      frames: [],
      diff: null,
      cause: null,
    };
    const outer: RunnerError = {
      name: 'Error',
      message: 'failed',
      frames: [],
      diff: null,
      cause: inner,
    };
    inner.cause = outer;
    const info = toErrorInfo(outer, [], { root, internalPaths: [], sources: new Map() });
    expect(info.causes.map((c) => c.error_tail)).toEqual(['Error: retry']);
  });
});

describe("an adapter's names", () => {
  test('join with its separator, the project leading a case’s node ID alone', () => {
    const [scenario] = buildReport(
      [{ ...caseResult(0, { euros: '1' }, null), project: 'chromium' }],
      { ...context, separator: ' › ' },
    ).report.scenarios;
    expect(scenario?.id).toBe('tests/coffee.test.ts › Coffee machine › Paying $euros');
    expect(scenario?.case_identity?.node_id).toBe(
      'chromium › tests/coffee.test.ts › Coffee machine › Paying 1 [1]',
    );
  });

  test("a title with substitutions keeps Vitest's phrase token as text in a per-case scenario", () => {
    const one = caseResult(0, { served: true }, null);
    const title = 'It {served:is served|is refused}';
    const shown = (titlePieces: TitlePiece[] | null) =>
      buildReport([{ ...one, title, meta: { ...one.meta, title, titlePieces } }], context).report
        .scenarios[0]?.narration.text;
    expect(shown(null)).toBe('It is served');
    expect(shown([{ literal: title }])).toBe(title);
  });
});
