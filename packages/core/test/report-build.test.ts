import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { CapturedCase, CapturedStep, TitlePiece } from '../src/capture.ts';
import type { Step } from '../src/schema.ts';
import type { RunnerError, ScenarioResult } from '../src/capture.ts';
import { type BuildContext, buildReport } from '../src/report/build.ts';
import { toErrorInfo } from '../src/report/errors.ts';
import { narrationFacts } from '../src/lint/facts.ts';
import {
  cases,
  context as groupingContext,
  substitution,
  literal,
  root,
  step,
} from './grouping-support.ts';
import { validateReport } from '../../../test/validate.ts';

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
      title: [{ literal: 'Buying a coffee' }],
      site: { file, line: 7, column: 40 },
    },
    row: null,
    status: 'passed',
    reason: null,
    errors: [],
    durationMs: 12.4,
    recorded,
    ...overrides,
  };
}

function caseResult(cells: Record<string, string | boolean>, customId: string | null) {
  return result({
    title: `Paying ${String(cells.euros)}`,
    meta: {
      ...result().meta,
      scenarioId: 'pay',
      groupCases: false,
      title: [{ literal: 'Paying $euros' }],
    },
    row: { cells, customId },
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

  test('A title declared twice in one block gets (2), with a warning', scenario(), () => {
    Given`two ${Gj.Scenario.l.s} declared with the ${Gj['Scenario title'].l} "Buying a coffee" in one ${Gj.Block.l}`;
    const twice = [result(), result({ meta: { ...result().meta, scenarioId: 's2' } })];
    When`the ${Gj.Report.l} is built`;
    const { report, warnings } = buildReport(twice, context);
    Then`the later one reports as "Buying a coffee (2)"`;
    expect(report.scenarios.map((s) => s.id)).toEqual([
      'tests/coffee.test.ts > Coffee machine > Buying a coffee',
      'tests/coffee.test.ts > Coffee machine > Buying a coffee (2)',
    ]);
    expect(report.scenarios[1]?.narration.text).toBe('Buying a coffee (2)');
    expect(validateReport(report)).toEqual([]);
    Then`the run warns about the repeat`;
    expect(warnings).toEqual([
      '"tests/coffee.test.ts > Coffee machine > Buying a coffee" is declared 2 times in one block; the later one reports as "Buying a coffee (2)".',
    ]);
  });

  test(
    'A `test.for` that declines the group reports each case as a per-case scenario',
    scenario(),
    () => {
      Given`three ${Gj.Case.l.s} of a ${Gj['Parameterized scenario'].l} with \`groupCases: false\`, the last two with one ${Gj.Row.l}`;
      const results = [
        caseResult({ euros: '1', served: false }, 'a-euro-short'),
        caseResult({ euros: '2', served: true }, null),
        caseResult({ euros: '2', served: true }, null),
      ];
      When`the ${Gj.Report.l} is built`;
      const { report } = buildReport(results, context);
      Then`each ${Gj.Case.l} is a ${Gj['Per-case scenario'].l} without a ${Gj['Parameter table'].l}, titled with its own values`;
      expect(report.scenarios.map((s) => [s.narration.text, s.parameters])).toEqual([
        ['Paying 1', null],
        ['Paying 2', null],
        ['Paying 2', null],
      ]);
      expect(validateReport(report)).toEqual([]);
      Then`each carries its ${Gj['Case ID'].l}, custom or the runner's, and a repeat takes (2)`;
      expect(report.scenarios.map((s) => [s.id, s.case_identity, s.slug])).toEqual([
        [
          'tests/coffee.test.ts > Coffee machine > Paying $euros',
          {
            id: 'a-euro-short',
            node_id: 'tests/coffee.test.ts > Coffee machine > Paying 1 [a-euro-short]',
          },
          'coffee/paying-euros[a-euro-short]',
        ],
        [
          'tests/coffee.test.ts > Coffee machine > Paying $euros',
          { id: '2, true', node_id: 'tests/coffee.test.ts > Coffee machine > Paying 2 [2, true]' },
          'coffee/paying-euros[2,-true]',
        ],
        [
          'tests/coffee.test.ts > Coffee machine > Paying $euros',
          {
            id: '2, true (2)',
            node_id: 'tests/coffee.test.ts > Coffee machine > Paying 2 [2, true (2)]',
          },
          'coffee/paying-euros[2,-true-(2)]',
        ],
      ]);
    },
  );

  test.for([
    [
      ['a', 'a', 'a (2)'],
      ['a', 'a (3)', 'a (2)'],
    ],
    [
      ['a', 'a (2)', 'a'],
      ['a', 'a (2)', 'a (3)'],
    ],
  ])('numbers a repeated case ID past the ones other cases have: %j', ([values = [], ids]) => {
    const specs = values.map((x) => ({
      cells: { x },
      steps: [step('then', [literal('it holds')])],
    }));
    const { report } = buildReport(cases('Probing', specs), context);
    expect(report.scenarios[0]?.parameters?.cases.map((c) => c.id)).toEqual(ids);
    expect(validateReport(report)).toEqual([]);
  });

  test("A step's attachment and substitutions reach the report with it", scenario(), () => {
    Given`a ${Gj.Scenario.l} whose when ${Gj.Step.l} carries the ${Gj.Attachment.l} State, and whose then ${Gj.Step.l} substitutes 2 euros`;
    const recordedScenario = result();
    When`the ${Gj.Report.l} is built`;
    const { report } = buildReport([recordedScenario], context);
    const [when, then] = report.scenarios[0]?.steps ?? [];
    Then`the when ${Gj.Step.l} holds the ${Gj.Attachment.l}, as JSON`;
    expect(when?.attachments).toEqual([{ label: 'State', content: '{}', content_type: 'json' }]);
    Then`the then ${Gj.Step.l} shows 2 as a value of its own, between its texts`;
    expect(then?.narration.parts).toEqual([
      { value: 'I pay ' },
      { rendered: '2' },
      { value: ' €' },
    ]);
  });

  test('numbers a repeated title past the ones other scenarios have', () => {
    const titled = (title: string, scenarioId: string) =>
      result({ title, meta: { ...result().meta, scenarioId, title: [{ literal: title }] } });
    const { report, warnings } = buildReport(
      [titled('Pay', 's1'), titled('Pay', 's2'), titled('Pay (2)', 's3')],
      context,
    );
    expect(report.scenarios.map((s) => s.narration.text)).toEqual(['Pay', 'Pay (3)', 'Pay (2)']);
    expect(validateReport(report)).toEqual([]);
    expect(warnings).toEqual([
      '"tests/coffee.test.ts > Coffee machine > Pay" is declared 2 times in one block; the later one reports as "Pay (3)".',
    ]);
  });

  test('folds titles to slugs keeping letters of every script', () => {
    const { report } = buildReport(
      [
        result({ meta: { ...result().meta, title: [{ literal: 'Zahlen für Kaffee' }] } }),
        result({
          meta: { ...result().meta, scenarioId: 's2', title: [{ literal: 'コーヒーを 買う' }] },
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

/** The frames of a failure in `files`, the innermost last, as a report of `project` shows them. */
function framesOf(project: string, ...files: string[]) {
  const frames = files.map((file) => ({ file, line: 1, column: 1, func: 'brew' })).reverse();
  const error: RunnerError = { name: 'Error', message: 'x', diff: null, frames, cause: null };
  return toErrorInfo(error, [], { root: project, internalPaths: [], sources: new Map() }).frames;
}

/** A project with a file of each name beside it, whose one line is `source`. */
function besideProject(source: string, ...names: string[]) {
  const parent = mkdtempSync(join(tmpdir(), 'given-frames-'));
  const project = join(parent, 'app');
  mkdirSync(join(project, 'node_modules'), { recursive: true });
  const files = names.map((name) => join(parent, name));
  for (const file of files) writeFileSync(file, source);
  return { project, files };
}

test(
  'A failure shows the source of modules outside the project, and of no other file there',
  scenario(),
  () => {
    Given`a failure whose stack names a module and a credentials file, both outside the project`;
    const { project, files } = besideProject('const price = 2;', 'price.ts', 'credentials');
    When`the ${Gj.Reporter.l} builds the failure's frames`;
    const [module, credentials] = framesOf(project, ...files);
    Then`the module's frame has its source line`;
    expect(module?.code).toBe('const price = 2;');
    Then`the credentials file's frame has its path and no source`;
    expect(credentials?.path).toMatch(/\/credentials$/);
    expect(credentials?.code).toBe('');
  },
);

describe('toErrorInfo', () => {
  test.for<[string, (project: string, file: string) => string]>([
    ['relative', (_, file) => relative(process.cwd(), file)],
    ['out of node_modules', (project) => `${project}/node_modules/../../credentials`],
  ])('reads no file outside the project by a path that leads there %s', ([, spelled]) => {
    const { project, files } = besideProject('secret', 'credentials');
    const [frame] = framesOf(project, spelled(project, files[0] ?? ''));
    expect(frame?.code).toBe('');
  });

  test("shows the source of the project's files of any kind", () => {
    const { project } = besideProject('');
    const file = join(project, 'Cup.vue');
    writeFileSync(file, '<template />');
    expect(framesOf(project, file)[0]?.code).toBe('<template />');
  });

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
    const [scenario] = buildReport([{ ...caseResult({ euros: '1' }, null), project: 'chromium' }], {
      ...context,
      separator: ' › ',
    }).report.scenarios;
    expect(scenario?.id).toBe('tests/coffee.test.ts › Coffee machine › Paying $euros');
    expect(scenario?.case_identity?.node_id).toBe(
      'chromium › tests/coffee.test.ts › Coffee machine › Paying 1 [1]',
    );
  });

  test('a per-case scenario words a phrase token only where the runner prints it as written', () => {
    const one = caseResult({ served: true }, null);
    const title = 'It {served:is served|is refused}';
    const declared = { ...one, title, meta: { ...one.meta, title: [{ literal: title }] } };
    const shown = (phraseTokens: boolean) =>
      buildReport([declared], { ...context, phraseTokens }).report.scenarios[0]?.narration.text;
    expect(shown(true)).toBe('It is served');
    expect(shown(false)).toBe(title);
  });
});

describe('the narration facts the lint reads', () => {
  const factsOf = (results: ScenarioResult[], phraseTokens = context.phraseTokens) => {
    const { report } = buildReport(results, { ...context, phraseTokens });
    const facts = narrationFacts(report, context.root);
    return {
      report,
      facts,
      sourceOf: (s: Step | undefined) => (s ? facts.get(s)?.source : undefined),
    };
  };

  const at = (line: number) => ({ file, line, column: 5 });
  const sited = (line: number, children: CapturedStep[] = []): CapturedStep => ({
    ...step('when', [literal(`step ${String(line)}`)], { children }),
    site: at(line),
  });

  test('map each step of a plain scenario, nested ones too, to where it was written', () => {
    const recorded = { steps: [sited(10, [sited(11)]), sited(12)], unread: [] };
    const { report, sourceOf } = factsOf([result({ recorded })]);
    const [outer, last] = report.scenarios[0]?.steps ?? [];
    expect(sourceOf(outer)).toEqual({ relpath: 'tests/coffee.test.ts', line: 10 });
    expect(sourceOf(outer?.children[0])).toEqual({ relpath: 'tests/coffee.test.ts', line: 11 });
    expect(sourceOf(last)).toEqual({ relpath: 'tests/coffee.test.ts', line: 12 });
  });

  test("map a grouped scenario's steps to its baseline case's", () => {
    const paid = (euros: string, line: number): CapturedStep => ({
      ...step('when', [literal('I pay '), substitution(euros, 'euros')]),
      site: at(line),
    });
    const results = cases('Paying $euros', [
      { cells: { euros: '1' }, steps: [paid('1', 20)] },
      { cells: { euros: '2' }, steps: [paid('2', 20)] },
    ]);
    const { report, sourceOf } = factsOf(results);
    expect(report.scenarios).toHaveLength(1);
    expect(sourceOf(report.scenarios[0]?.steps[0])).toEqual({
      relpath: 'tests/coffee.test.ts',
      line: 20,
    });
  });

  test("keep the phrases of a step's phrase tokens, which the report shows one of", () => {
    const phrase = substitution('member', 'member', {
      phrases: { true: 'member', false: 'customer' },
    });
    const recorded = { steps: [step('when', [literal('a '), phrase])], unread: [] };
    const { report, facts } = factsOf([result({ recorded })]);
    const first = report.scenarios[0]?.steps[0];
    expect(first && facts.get(first)).toEqual({
      source: null,
      phrases: [{ true: 'member', false: 'customer' }],
    });
  });

  test('keep both phrases of a title shown on its own, which reads as the one its case took', () => {
    const one = caseResult({ served: true }, null);
    const title = 'It {served:is served|is refused}';
    const shown = { ...one, title, meta: { ...one.meta, title: [{ literal: title }] } };
    const { report, facts } = factsOf([shown], true);
    const [scenario] = report.scenarios;
    expect(scenario?.narration.text).toBe('It is served');
    expect(scenario && facts.get(scenario)).toEqual({
      source: null,
      phrases: [{ true: 'is served', false: 'is refused' }],
    });
  });

  test("read a grouped title's phrases from its placeholders", () => {
    const vip = "${vip ? 'as a VIP' : 'as a client'}";
    const title: TitlePiece[] = [
      { literal: 'Pays ' },
      {
        substitution: vip,
        shape: { kind: 'phrase', name: 'vip', whenTrue: 'as a VIP', whenFalse: 'as a client' },
      },
    ];
    const results = cases('Pays $vip', [{ cells: { vip: true } }, { cells: { vip: false } }]).map(
      (r) => ({ ...r, meta: { ...r.meta, title } }),
    );
    const { report, facts } = factsOf(results);
    const [scenario] = report.scenarios;
    expect(scenario?.parameters).not.toBeNull();
    expect(scenario && facts.get(scenario)?.phrases).toEqual([
      { true: 'as a VIP', false: 'as a client' },
    ]);
  });

  test('never reach the report', () => {
    const plainSteps = { steps: [step('when', [literal('step')])], unread: [] };
    const sitedSteps = { steps: [{ ...step('when', [literal('step')]), site: at(3) }], unread: [] };
    const without = factsOf([result({ recorded: plainSteps })]);
    const withSites = factsOf([result({ recorded: sitedSteps })]);
    expect(without.sourceOf(without.report.scenarios[0]?.steps[0])).toBeNull();
    expect(withSites.sourceOf(withSites.report.scenarios[0]?.steps[0])).toEqual({
      relpath: 'tests/coffee.test.ts',
      line: 3,
    });
    expect(withSites.report).toEqual(without.report);
  });
});
