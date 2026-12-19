import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { RuleId } from '../src/lint/catalog.ts';
import { RULES } from '../src/lint/catalog.ts';
import type { NarrationFacts } from '../src/lint/facts.ts';
import type { LintOption } from '../src/lint/config.ts';
import { lintReport } from '../src/lint/lint.ts';
import { runRules } from '../src/lint/rules.ts';
import type {
  Glossary,
  GlossaryTerm,
  NarrationPart,
  Phase,
  Report,
  Scenario,
  Step,
} from '../src/schema.ts';

const SOURCE = { relpath: 'test/kiosk.test.ts', line: 4 };
const NO_FACTS: NarrationFacts = new Map();

function stepOf(phase: Phase, parts: NarrationPart[] | string, children: Step[] = []): Step {
  const list = typeof parts === 'string' ? [{ value: parts }] : parts;
  return {
    phase,
    narration: { text: list.map(partText).join(''), parts: list },
    children,
    attachments: [],
    pins: null,
    fixture_name: null,
  };
}

function partText(part: NarrationPart): string {
  if ('value' in part) return part.value;
  if ('rendered' in part) return part.rendered;
  if ('display' in part) return part.display;
  return `{${part.name}}`;
}

function scenarioOf(overrides: Partial<Scenario> = {}): Scenario {
  return {
    id: 'test/kiosk.test.ts > buys a coffee',
    narration: { text: 'buys a coffee', parts: [{ value: 'buys a coffee' }] },
    suite: ['test', 'kiosk.test.ts'],
    case_identity: null,
    slug: 'buys-a-coffee',
    tags: [],
    status: 'passed',
    duration_ms: 1,
    steps: [stepOf('given', 'a kiosk'), stepOf('when', 'I buy'), stepOf('then', 'it pours')],
    parameters: null,
    error: null,
    reason: null,
    source: SOURCE,
    story_ids: [],
    pins: null,
    ...overrides,
  };
}

function termOf(canonical: string, overrides: Partial<GlossaryTerm> = {}): GlossaryTerm {
  return {
    id: canonical.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    kind: null,
    canonical,
    definition: null,
    source: { relpath: 'GLOSSARY.md', line: 7 },
    section: null,
    avoid: [],
    ...overrides,
  };
}

function reportOf(scenarios: Scenario[], glossary: Glossary | null = null): Report {
  return {
    $schema: 'https://example.test/report.json',
    metadata: {
      project: 'kiosk',
      timestamp: '2026-12-19T00:00:00Z',
      tools: [],
      commit_sha: null,
      title: null,
      report_url: null,
      kind: 'report',
      schema_version: 1,
    },
    scenarios,
    glossary,
    stories: [],
  };
}

/** Runs one rule, as `describe` names it. */
function runner(rule: RuleId) {
  return (report: Report, facts: NarrationFacts = NO_FACTS) =>
    runRules(report, facts, new Set([rule]));
}

describe('missing-phase', () => {
  const run = runner('missing-phase');

  test('A passed scenario without a When is missing a phase', scenario(), () => {
    Given`a passed ${Gj.Scenario.l} whose ${Gj.Step.l.s} have no When ${Gj.Phase.l}`;
    const report = reportOf([
      scenarioOf({ steps: [stepOf('given', 'a kiosk'), stepOf('then', 'it pours')] }),
    ]);
    When`the ${Gj['Narration lint'].l} runs`;
    const findings = run(report);
    Then`a ${Gj['Lint finding'].l} names the missing phase at the scenario's line`;
    expect(findings).toEqual([
      {
        rule: 'missing-phase',
        subject: 'test/kiosk.test.ts > buys a coffee',
        location: SOURCE,
        message: 'missing: When',
      },
    ]);
  });

  test("the phases count over the whole step tree, and a failed scenario's not at all", () => {
    const nested = scenarioOf({
      steps: [stepOf('given', 'a kiosk', [stepOf('given', 'with cups')]), stepOf('when', 'I buy')],
    });
    const failed = scenarioOf({ status: 'failed', steps: [] });
    expect(run(reportOf([nested, failed])).map((f) => f.message)).toEqual(['missing: Then']);
    expect(run(reportOf([scenarioOf({ steps: [] })]))[0]?.message).toBe(
      'missing: Given, When, Then',
    );
  });

  test("a case's subject is its node ID, the project leading it", () => {
    const perCase = scenarioOf({
      case_identity: { id: '1', node_id: 'chromium > test/kiosk.test.ts > pays 1 [1]' },
      steps: [],
    });
    expect(run(reportOf([perCase]))[0]?.subject).toBe('chromium > test/kiosk.test.ts > pays 1 [1]');
  });
});

describe('tag-shadows-term', () => {
  const run = runner('tag-shadows-term');

  test('A tag that derives a term id shadows the term', scenario(), () => {
    Given`two ${Gj.Scenario.l.s} with the ${Gj.Tag.l} "Glossary", which a ${Gj.Term.l} is named`;
    const glossary = { terms: [termOf('Glossary')] };
    const report = reportOf(
      [
        scenarioOf({ tags: ['Glossary'] }),
        scenarioOf({ id: 'test/kiosk.test.ts > refunds', tags: ['Glossary', 'glossary'] }),
      ],
      glossary,
    );
    When`the ${Gj['Narration lint'].l} runs`;
    const findings = run(report);
    Then`one ${Gj['Lint finding'].l} names the tag and counts its scenarios`;
    expect(findings).toEqual([
      {
        rule: 'tag-shadows-term',
        subject: 'glossary',
        location: null,
        message:
          "tag 'Glossary' duplicates glossary term 'Glossary' (2 scenarios, e.g. test/kiosk.test.ts > buys a coffee)",
      },
    ]);
  });

  test('one scenario reads singular; a tag deriving no id or no term id is fine', () => {
    const glossary = { terms: [termOf('Guest')] };
    const report = reportOf([scenarioOf({ tags: ['guest', '€', 'checkout'] })], glossary);
    expect(run(report).map((f) => f.message)).toEqual([
      "tag 'guest' duplicates glossary term 'Guest' (1 scenario, e.g. test/kiosk.test.ts > buys a coffee)",
    ]);
  });
});

describe('dead-term', () => {
  const run = runner('dead-term');

  test('A term no title and no step refers to is dead', scenario(), () => {
    Given`a ${Gj.Glossary.l} of two ${Gj.Term.l.s}, one of which a ${Gj.Step.l} refers to`;
    const glossary = { terms: [termOf('Guest'), termOf('Booking')] };
    const ref = { term_id: 'guest', display: 'guest' };
    const report = reportOf(
      [scenarioOf({ steps: [stepOf('given', [{ value: 'a ' }, ref])] })],
      glossary,
    );
    When`the ${Gj['Narration lint'].l} runs with the \`dead-term\` rule on`;
    const findings = run(report);
    Then`the other ${Gj.Term.l} is a ${Gj['Lint finding'].l} at its line in the glossary`;
    expect(findings).toEqual([
      {
        rule: 'dead-term',
        subject: 'booking',
        location: { relpath: 'GLOSSARY.md', line: 7 },
        message: "term 'Booking' is referenced by no scenario title and no step",
      },
    ]);
  });

  test('a term ref in a title or a nested step keeps a term alive', () => {
    const glossary = { terms: [termOf('Guest'), termOf('Room')] };
    const report = reportOf(
      [
        scenarioOf({
          narration: { text: 'Guest', parts: [{ term_id: 'guest', display: 'Guest' }] },
          steps: [stepOf('given', 'a', [stepOf('given', [{ term_id: 'room', display: 'room' }])])],
        }),
      ],
      glossary,
    );
    expect(run(report)).toEqual([]);
  });
});

describe('unresolved-definition-ref', () => {
  const run = runner('unresolved-definition-ref');

  test('A bold span naming no term is an unresolved definition ref', scenario(), () => {
    Given`a ${Gj.Term.l} whose definition bolds Guest, a ${Gj.Term.l}, and twice Gest, which no ${Gj.Term.l} is named`;
    const glossary = {
      terms: [
        termOf('Guest'),
        termOf('Booking', {
          definition: {
            text: 'A **Guest** holds it, or a **Gest**, never a **Gest**.',
            parts: [],
          },
        }),
      ],
    };
    When`the ${Gj['Narration lint'].l} runs`;
    const findings = run(reportOf([], glossary));
    Then`one ${Gj['Lint finding'].l} names Gest, and none the ${Gj['Definition ref'].l} to Guest`;
    expect(findings).toEqual([
      {
        rule: 'unresolved-definition-ref',
        subject: 'booking',
        location: { relpath: 'GLOSSARY.md', line: 7 },
        message: "definition of 'Booking' bolds 'Gest', which names no glossary term",
      },
    ]);
  });

  test('emphasis, and bold holding code, are no definition refs', () => {
    const definition = { text: 'An *Ghost* or **`Ghost`** or **Ghost**.', parts: [] };
    const glossary = { terms: [termOf('Booking', { definition })] };
    expect(run(reportOf([], glossary)).map((f) => f.message)).toEqual([
      "definition of 'Booking' bolds 'Ghost', which names no glossary term",
    ]);
  });
});

describe('avoided-word', () => {
  const run = runner('avoided-word');

  const glossary = {
    terms: [termOf('Guest', { avoid: ['client (the CRM word)', 'customer'] }), termOf('Visitor')],
  };

  test("Step text that uses an avoided word is reported at the step's line", scenario(), () => {
    Given`a ${Gj.Term.l} with the ${Gj['Avoided word'].l} "client"`;
    const step = stepOf('when', 'two Clients check in');
    const report = reportOf([scenarioOf({ steps: [stepOf('given', 'a kiosk'), step] })], glossary);
    const facts = new Map([
      [step, { source: { relpath: 'test/kiosk.test.ts', line: 9 }, phrases: [] }],
    ]);
    When`the ${Gj['Narration lint'].l} runs over a ${Gj.Step.l} that says "Clients"`;
    const findings = run(report, facts);
    Then`a ${Gj['Lint finding'].l} points at the step's ${Gj['Call site'].l}`;
    expect(findings).toEqual([
      {
        rule: 'avoided-word',
        subject: 'test/kiosk.test.ts > buys a coffee',
        location: { relpath: 'test/kiosk.test.ts', line: 9 },
        message: "step text uses 'client', which the glossary avoids in favour of 'Guest'",
      },
    ]);
  });

  test("a title is read first, and a step without a source points at the scenario's", () => {
    const report = reportOf(
      [
        scenarioOf({
          narration: { text: 'a customer buys', parts: [{ value: 'a customer buys' }] },
          steps: [stepOf('when', 'the customer pays'), stepOf('then', 'a client')],
        }),
      ],
      glossary,
    );
    expect(run(report).map((f) => [f.message, f.location])).toEqual([
      ["step text uses 'client', which the glossary avoids in favour of 'Guest'", SOURCE],
      ["scenario title uses 'customer', which the glossary avoids in favour of 'Guest'", SOURCE],
    ]);
  });

  test('code spans, term refs, values and placeholders are not read', () => {
    const parts: NarrationPart[] = [
      { value: 'a `client` and ' },
      { term_id: 'guest', display: 'client' },
      { rendered: 'client' },
      {
        name: 'vip',
        column_id: 'vip',
        literal: false,
        phrases: { true: 'a VIP', false: 'a customer' },
      },
    ];
    const narration = { text: parts.map(partText).join(''), parts };
    const report = reportOf([scenarioOf({ narration, steps: [stepOf('given', parts)] })], glossary);
    expect(run(report)).toEqual([]);
  });

  test("both phrases of a title's phrase token are read from its facts", () => {
    const scenario = scenarioOf({
      narration: { text: 'pays as a VIP', parts: [{ value: 'pays as a VIP' }] },
      steps: [],
    });
    const report = reportOf([scenario], { terms: [termOf('Guest', { avoid: ['client'] })] });
    const facts = new Map([
      [scenario, { source: null, phrases: [{ true: 'as a VIP', false: 'as a client' }] }],
    ]);
    expect(run(report, facts).map((f) => [f.message, f.location])).toEqual([
      ["scenario title uses 'client', which the glossary avoids in favour of 'Guest'", SOURCE],
    ]);
  });

  test("both phrases of a step's phrase token are read from what it was captured with", () => {
    const step = stepOf('when', [{ value: 'a ' }, { rendered: 'member' }, { value: ' pays' }]);
    const report = reportOf([scenarioOf({ steps: [step] })], glossary);
    const facts = new Map([
      [step, { source: null, phrases: [{ true: 'member', false: 'customer' }] }],
    ]);
    expect(run(report, facts).map((f) => f.message)).toEqual([
      "step text uses 'customer', which the glossary avoids in favour of 'Guest'",
    ]);
  });

  test('a word avoided by two terms names both, and only whole words count', () => {
    const shared = {
      terms: [termOf('Guest', { avoid: ['customer'] }), termOf('Visitor', { avoid: ['Customer'] })],
    };
    const report = reportOf(
      [scenarioOf({ steps: [stepOf('given', 'customers'), stepOf('when', 'customerservice')] })],
      shared,
    );
    expect(run(report).map((f) => f.message)).toEqual([
      "step text uses 'customer', which the glossary avoids in favour of 'Guest' or 'Visitor'",
    ]);
  });

  test('a narration without parts is read from its text, and hyphens match spaces', () => {
    const hyphen = { terms: [termOf('Guest', { avoid: ['walk in'] })] };
    const bare = stepOf('given', 'x');
    const textOnly = { ...bare, narration: { text: 'a walk-in', parts: [] } };
    const report = reportOf([scenarioOf({ steps: [textOnly] })], hyphen);
    expect(run(report).map((f) => f.message)).toEqual([
      "step text uses 'walk in', which the glossary avoids in favour of 'Guest'",
    ]);
  });
});

describe('runRules', () => {
  test('runs only the rules enabled', () => {
    const report = reportOf([scenarioOf({ steps: [] })]);
    expect(runRules(report, NO_FACTS, new Set())).toEqual([]);
  });

  test('without a glossary, the term rules find nothing', () => {
    const report = reportOf([scenarioOf({ tags: ['guest'] })]);
    expect(runRules(report, NO_FACTS, new Set(RULES))).toEqual([]);
  });
});

describe('lintReport', () => {
  test('runs the rules not set off and applies the option', () => {
    const report = reportOf([scenarioOf({ steps: [] })], { terms: [termOf('Guest')] });
    const lint = (option?: LintOption) => lintReport(report, NO_FACTS, option, ' > ');
    expect(lint().map((f) => f.rule)).toEqual(['missing-phase']);
    const option = { rules: { 'dead-term': 'error', 'missing-phase': 'off' } } as const;
    expect(lint(option).map((f) => [f.rule, f.severity])).toEqual([['dead-term', 'error']]);
  });
});
