import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { CapturedPart } from '../src/capture.ts';
import { GivenError } from '../src/errors.ts';
import { readGlossary } from '../src/glossary/read.ts';
import { buildReport } from '../src/report/build.ts';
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

function plainScenario(parts: CapturedPart[], title = 'A {@Guest} books') {
  const [result] = cases(title, [{ cells: {}, steps: [step('when', parts)] }]);
  if (!result) throw new Error('no case');
  return { ...result, row: null };
}

describe('term refs in the report', () => {
  test(
    "A step's term refs resolve against the glossary, which the report carries",
    scenario(),
    () => {
      Given`a ${Gj.Glossary.l} with the ${Gj.Term.l.s} Guest and Room`;
      const configured = { ...context, glossary };
      Given`a ${Gj.Step.l} whose ${Gj['Term ref'].l.s} name Guest, and Room as room`;
      const results = [
        plainScenario([termPart('Guest'), literal(' books a '), termPart('Room', 'room')]),
      ];
      When`the ${Gj.Report.l} is built`;
      const { report } = buildReport(results, configured);
      expect(validateReport(report)).toEqual([]);
      Then`the ${Gj.Report.l} carries the ${Gj.Glossary.l}`;
      expect(report.glossary).toBe(glossary);
      Then`each ${Gj['Term ref'].l} points at its ${Gj.Term.l}, in the form the ${Gj.Step.l} wrote`;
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

  test('a plain title reads its term tokens', () => {
    const { report } = buildReport([plainScenario([literal('x')])], { ...context, glossary });
    expect(report.scenarios[0]?.narration).toEqual({
      text: 'A Guest books',
      parts: [{ value: 'A ' }, { term_id: 'guest', display: 'Guest' }, { value: ' books' }],
    });
  });

  test('a per-case title reads its phrase tokens with the case’s row', () => {
    const results = cases('The coffee {served:is served|is refused}', [
      { cells: { served: true }, steps: [step('then', [literal('done')])] },
      { cells: { served: false }, steps: [step('then', [literal('done')])] },
    ]).map((r) => ({ ...r, meta: { ...r.meta, groupCases: false } }));
    const { report } = buildReport(results, context);
    expect(report.scenarios.map((s) => s.narration.text)).toEqual([
      'The coffee is served',
      'The coffee is refused',
    ]);
  });

  test("resolve in a grouped scenario's title", () => {
    const results = cases('A {@Guest} pays $euros', [
      { cells: { euros: '1' }, steps: [step('when', [literal('I pay')])] },
      { cells: { euros: '2' }, steps: [step('when', [literal('I pay')])] },
    ]);
    const { report } = buildReport(results, { ...context, glossary });
    expect(report.scenarios[0]?.narration.parts.slice(0, 2)).toEqual([
      { value: 'A ' },
      { term_id: 'guest', display: 'Guest' },
    ]);
  });

  test('A term ref to a term the glossary lacks fails the run', scenario(), () => {
    Given`a ${Gj.Glossary.l} without the ${Gj.Term.l} Customer`;
    const configured = { ...context, glossary };
    Given`a ${Gj.Step.l} whose ${Gj['Term ref'].l} names Customer`;
    const results = [plainScenario([termPart('Customer')], 'Plain')];
    When`the ${Gj.Report.l} is built`
      .Then`the run fails, saying the ${Gj.Glossary.l} does not have Customer`;
    const build = () => buildReport(results, configured);
    expect(build).toThrow(GivenError);
    expect(build).toThrow("names the term 'Customer', which the glossary does not have");
  });

  test('a term without a configured glossary fails the run', () => {
    expect(() => buildReport([plainScenario([termPart('Guest')], 'Plain')], context)).toThrow(
      "a step names the term 'Guest', but no glossary is configured: given({ glossary: { file: … } }) or given({ glossary: { module: … } }).",
    );
  });
});
