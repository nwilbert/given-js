import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { CapturedPart, TitlePiece } from '../src/capture.ts';
import { GivenError } from '../src/errors.ts';
import { readGlossary } from '../src/glossary/read.ts';
import { buildReport } from '../src/report/build.ts';
import { withPlaceholders } from '../src/title-tokens.ts';
import { validateReport } from '../../../test/validate.ts';
import { cases, context, literal, step } from './grouping-support.ts';

const glossaryRoot = fileURLToPath(new URL('fixtures/glossary/table/', import.meta.url));
const glossary = readGlossary(
  { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
  glossaryRoot,
);

function termPart(name: string, display = name): CapturedPart {
  return { kind: 'term', name, display, expression: `Pg.${name}` };
}

/** `A ${terms.guest} …`, as an adapter resolves it. */
const guestTitle = (rest: string): TitlePiece[] => [
  { literal: 'A ' },
  { substitution: '${terms.guest}', term: { name: 'Guest', display: 'guest' } },
  ...withPlaceholders([{ literal: rest }]),
];

function plainScenario(parts: CapturedPart[], title = 'Plain') {
  const [result] = cases(title, [{ cells: {}, steps: [step('when', parts)] }]);
  if (!result) throw new Error('no case');
  return { ...result, row: null };
}

describe('term refs in the report', () => {
  test(
    "A step's term refs resolve against the glossary, which the report carries",
    scenario(),
    () => {
      Given`a ${gj.glossary} with the ${gj.term.s} Guest and Room`;
      const configured = { ...context, glossary };
      Given`a ${gj.step} whose ${gj.termRef.s} name Guest, and Room as room`;
      const results = [
        plainScenario([termPart('Guest'), literal(' books a '), termPart('Room', 'room')]),
      ];
      When`the ${gj.report} is built`;
      const { report } = buildReport(results, configured);
      expect(validateReport(report)).toEqual([]);
      Then`the ${gj.report} carries the ${gj.glossary}`;
      expect(report.glossary).toBe(glossary);
      Then`each ${gj.termRef} points at its ${gj.term}, in the form the ${gj.step} wrote`;
      expect(report.scenarios[0]?.steps[0]?.narration).toEqual({
        text: 'Guest books a room',
        parts: [
          { term_id: 'guest', display: 'Guest' },
          { value: ' books a ' },
          { term_id: 'room', display: 'room' },
        ],
      });
    },
  );

  test('a plain title shows its term refs, and its ID and slug read as it does', () => {
    const plain = plainScenario([literal('x')]);
    const result = {
      ...plain,
      title: 'A guest books',
      meta: { ...plain.meta, title: guestTitle(' books') },
    };
    const { report } = buildReport([result], { ...context, glossary });
    expect(report.scenarios[0]).toMatchObject({
      id: 'coffee.test.ts > A guest books',
      slug: 'coffee/a-guest-books',
      narration: {
        text: 'A guest books',
        parts: [{ value: 'A ' }, { term_id: 'guest', display: 'guest' }, { value: ' books' }],
      },
    });
  });

  const paying = (groupCases: boolean) =>
    cases('A guest pays $euros', [
      { cells: { euros: '1' }, steps: [step('when', [literal('I pay')])] },
      { cells: { euros: '2' }, steps: [step('when', [literal('I pay')])] },
    ]).map((r) => ({ ...r, meta: { ...r.meta, groupCases, title: guestTitle(' pays $euros') } }));

  test("resolve in a grouped scenario's title, beside its placeholders", () => {
    const { report } = buildReport(paying(true), { ...context, glossary });
    expect(report.scenarios.map((s) => s.id)).toEqual(['coffee.test.ts > A guest pays $euros']);
    expect(report.scenarios[0]?.narration.parts).toMatchObject([
      { value: 'A ' },
      { term_id: 'guest', display: 'guest' },
      { value: ' pays ' },
      { column_id: 'euros' },
    ]);
  });

  test("resolve in a per-case scenario's title, beside its case's values", () => {
    const { report } = buildReport(paying(false), { ...context, glossary });
    expect(report.scenarios.map((s) => s.narration.parts)).toEqual(
      ['1', '2'].map((euros) => [
        { value: 'A ' },
        { term_id: 'guest', display: 'guest' },
        { value: ` pays ${euros}` },
      ]),
    );
    expect(report.scenarios[0]?.case_identity?.node_id).toBe('coffee.test.ts > A guest pays 1 [1]');
  });

  test('a term ref that only a failed case varies refuses nothing', () => {
    const arrives = (display: string) =>
      step('given', [termPart('Guest', display), literal(' arrives')]);
    const { report } = buildReport(
      cases('Greeting $name', [
        { cells: { name: 'Alice' }, steps: [arrives('Alice')] },
        { cells: { name: 'Bob' }, steps: [arrives('Bob')], status: 'failed' },
      ]),
      { ...context, glossary },
    );
    expect(report.scenarios[0]?.steps[0]?.narration.text).toBe('Alice arrives');
  });

  test('A term ref to a term the glossary lacks fails the run', scenario(), () => {
    Given`a ${gj.glossary} without the ${gj.term} Customer`;
    const configured = { ...context, glossary };
    Given`a ${gj.step} whose ${gj.termRef} names Customer`;
    const results = [plainScenario([termPart('Customer')], 'Plain')];
    When`the ${gj.report} is built`;
    Then`the run fails, saying the ${gj.glossary} does not have Customer`;
    const build = () => buildReport(results, configured);
    expect(build).toThrow(GivenError);
    expect(build).toThrow("names the term 'Customer', which the glossary does not have");
  });

  test('a term without a configured glossary fails the run', () => {
    expect(() => buildReport([plainScenario([termPart('Guest')], 'Plain')], context)).toThrow(
      "a step names the term 'Guest', but no glossary is configured. Name one in the glossary option: { file: … } or { module: … }.",
    );
  });
});
