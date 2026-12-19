import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { forgetFiles } from '../src/record/cases.ts';
import type { CallSite } from '../src/capture.ts';
import { captureCallSite, parseCallSiteLine, stackFrames } from '../src/source/call-site.ts';
import { GivenError } from '../src/errors.ts';
import { describeSite } from '../src/source/call-site.ts';
import {
  checkScenarioSite,
  functionParams,
  nodeStartAt,
  readScenarioCall,
  readTitle,
  readTemplate,
} from '../src/source/parse.ts';
import { fixture, siteOf } from './source-support.ts';

describe('parseCallSiteLine', () => {
  test('parses Windows paths, file URLs and the ?vitest= query', () => {
    expect(parseCallSiteLine(String.raw`    at C:\Users\a b\x.test.ts:3:7`)).toEqual({
      file: String.raw`C:\Users\a b\x.test.ts`,
      line: 3,
      column: 7,
    });
    const url = pathToFileURL(fixture).href;
    expect(parseCallSiteLine(`    at fn (${url}?vitest=1:10:2)`)).toEqual({
      file: fixture,
      line: 10,
      column: 2,
    });
    expect(parseCallSiteLine('    at /home/u/t.test.ts:1:1')).toEqual({
      file: '/home/u/t.test.ts',
      line: 1,
      column: 1,
    });
    expect(parseCallSiteLine('    at new Promise (<anonymous>)')).toBeNull();
    expect(parseCallSiteLine('Error')).toBeNull();
  });

  test('parses paths with parentheses, as in route groups and Program Files (x86)', () => {
    const route = '/repo/app/(marketing)/page.test.ts';
    expect(parseCallSiteLine(`    at Object.<anonymous> (${route}:3:5)`)).toEqual({
      file: route,
      line: 3,
      column: 5,
    });
    const windows = String.raw`C:\Program Files (x86)\x.test.ts`;
    expect(parseCallSiteLine(`    at async fn (${windows}:3:7)`)).toEqual({
      file: windows,
      line: 3,
      column: 7,
    });
    expect(parseCallSiteLine(`    at ${windows}:3:7`)).toEqual({
      file: windows,
      line: 3,
      column: 7,
    });
  });

  test('captures the caller of a function', () => {
    function step(): CallSite | null {
      return captureCallSite(step);
    }
    const site = step();
    expect(normalize(site?.file ?? '')).toBe(fileURLToPath(import.meta.url));
  });
});

describe('readTemplate', () => {
  test('reads a file again once the worker has forgotten its files', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'given-source-')), 'edited.test.ts');
    const site = { file, line: 1, column: 1 };
    writeFileSync(file, 'When`I pay ${euros} €`;\n');
    expect(readTemplate(site, ['I pay ', ' €'])).toEqual({
      substitutions: [{ kind: 'name', text: 'euros' }],
    });
    writeFileSync(file, 'When`I pay ${cents} cents`;\n');
    expect(readTemplate(site, ['I pay ', ' cents'])).toHaveProperty('unread');
    forgetFiles();
    expect(readTemplate(site, ['I pay ', ' cents'])).toEqual({
      substitutions: [{ kind: 'name', text: 'cents' }],
    });
  });

  test('reads a bare name', () => {
    expect(readTemplate(siteOf('When`I pay'), ['I pay ', ' €'])).toEqual({
      substitutions: [{ kind: 'name', text: 'euros' }],
    });
  });

  test('reads a phrase', () => {
    expect(readTemplate(siteOf('Then`the coffee'), ['the coffee ', ''])).toEqual({
      substitutions: [
        { kind: 'phrase', name: 'served', whenTrue: 'is served', whenFalse: 'is refused' },
      ],
    });
  });

  test("reads through TypeScript's assertions, which change no value", () => {
    expect(readTemplate(siteOf('When`I cast'), ['I cast ', ' € and ', ''])).toEqual({
      substitutions: [
        { kind: 'name', text: 'euros' },
        { kind: 'expression', text: 'order.total' },
      ],
    });
    expect(readTemplate(siteOf('Then`the cast coffee'), ['the cast coffee ', ''])).toEqual({
      substitutions: [
        { kind: 'phrase', name: 'served', whenTrue: 'is served', whenFalse: 'is refused' },
      ],
    });
  });

  test('reads a compound expression', () => {
    expect(readTemplate(siteOf('Then`it costs'), ['it costs ', ''])).toEqual({
      substitutions: [{ kind: 'expression', text: 'order.total' }],
    });
  });

  test('reads fmt and literal by their first argument', () => {
    expect(readTemplate(siteOf('Then`it shows'), ['it shows ', ''])).toEqual({
      substitutions: [{ kind: 'fmt', text: 'price' }],
    });
    expect(readTemplate(siteOf('Given`a guest'), ['a guest named ', ''])).toEqual({
      substitutions: [{ kind: 'literal', text: 'name' }],
    });
  });

  test('counts UTF-16 columns after non-ASCII text on the line', () => {
    expect(readTemplate(siteOf('When`after unicode'), ['after unicode ', ''])).toEqual({
      substitutions: [{ kind: 'name', text: 'x' }],
    });
  });

  test('reads a multi-line template', () => {
    expect(readTemplate(siteOf('When`a multi-line'), ['a multi-line\n  template ', ''])).toEqual({
      substitutions: [{ kind: 'name', text: 'y' }],
    });
  });

  test('reports a template that no longer matches', () => {
    expect(readTemplate(siteOf('When`I pay'), ['I owe ', ' €'])).toEqual({
      unread: expect.stringContaining('no longer matches') as string,
    });
  });

  test('reports an unreadable file', () => {
    const site = { file: fixture + '.missing', line: 1, column: 1 };
    expect(readTemplate(site, ['x'])).toEqual({
      unread: expect.stringContaining('cannot read') as string,
    });
  });
});

describe('readScenarioCall', () => {
  test('reads a plain test title', () => {
    expect(readScenarioCall(siteOf('scenario({ tags'))).toMatchObject({
      title: [{ literal: 'Buying a coffee' }],
      table: null,
      casesArgument: null,
    });
  });

  test('reads a template title, with its substitutions', () => {
    expect(readScenarioCall(siteOf('scenario(), () => {});\n  test(`Held'))).toMatchObject({
      title: [{ literal: 'Template title' }],
    });
    expect(readScenarioCall(siteOf('scenario(), () => {});\n  test.for'))).toMatchObject({
      title: [{ literal: 'Held ' }, { substitution: '${1}' }],
    });
  });

  test('reads a test.for with cases(…)', () => {
    const read = readScenarioCall(siteOf('scenario(), ({ euros }) => {});\n  test.each'));
    expect(read).toMatchObject({ title: [{ literal: 'Paying for a coffee' }], table: 'for' });
    expect(read).toHaveProperty('casesArgument.start', nodeStartAt(siteOf('cases(['), 'cases'));
  });

  test('reports an unreadable file, and a site without a scenario(…) call', () => {
    expect(readScenarioCall({ file: fixture + '.missing', line: 1, column: 1 })).toEqual({
      unread: expect.stringContaining('cannot read') as string,
    });
    expect(readScenarioCall(siteOf('When`I pay'))).toEqual({
      unread: expect.stringContaining('no scenario(…) call at') as string,
    });
  });

  test('reads a scenario(…) spread into the test options', () => {
    expect(readScenarioCall(siteOf('scenario(), timeout'))).toMatchObject({
      title: [{ literal: 'Spread title' }],
      table: null,
      casesArgument: null,
    });
    const read = readScenarioCall(siteOf('scenario() }, ({ a })'));
    expect(read).toMatchObject({ title: [{ literal: 'Spread rows $a' }], table: 'for' });
    expect(read).toHaveProperty('casesArgument.start', nodeStartAt(siteOf('cases([{ a'), 'cases'));
  });

  test('reads a test.each without cases(…)', () => {
    expect(readScenarioCall(siteOf('scenario(), ({ euros }) => {});\n});'))).toMatchObject({
      title: [{ literal: 'Each without cases' }],
      table: 'each',
      casesArgument: null,
    });
  });
});

describe('checkScenarioSite', () => {
  test("refuses a scenario(…) that no call takes, naming its line and the test's options", () => {
    const site = siteOf('scenario({ row: 1 })');
    expect(() => {
      checkScenarioSite(site);
    }).toThrow(
      new GivenError(
        `scenario(…) at ${describeSite(site)} is not in a test's options, so the report would show each test it marks at that line. Call scenario() in each test's own options: test('…', scenario(), …).`,
      ),
    );
  });

  test('passes one in the options, spread into them or among the details a test takes', () => {
    for (const needle of ['scenario({ tags', 'scenario(), timeout', 'scenario({ row: { noted']) {
      expect(() => {
        checkScenarioSite(siteOf(needle));
      }).not.toThrow();
    }
  });

  test('passes a call it cannot read', () => {
    expect(() => {
      checkScenarioSite(null);
      checkScenarioSite({ file: fixture + '.missing', line: 1, column: 1 });
    }).not.toThrow();
  });
});

describe('nodeStartAt', () => {
  test('is null for an unreadable file', () => {
    expect(nodeStartAt({ file: fixture + '.missing', line: 1, column: 1 }, 'cases')).toBeNull();
  });
});

describe('functionParams', () => {
  test('reads names from a Babel-like arrow without parentheses', () => {
    const babelLike = Object.assign((amount: number) => amount, {
      toString: () => 'amount => amount',
    });
    expect(functionParams(babelLike)).toEqual(['amount']);
  });

  test('reads names with defaults', () => {
    expect(
      functionParams(async function f(a: number, b = 2) {
        return Promise.resolve(a + b);
      }),
    ).toEqual(['a', 'b']);
  });

  test('returns null for text that does not parse', () => {
    const unparsable = Object.assign((amount: number) => amount, { toString: () => '=> {' });
    expect(functionParams(unparsable)).toBeNull();
  });

  test('returns null for a destructured parameter', () => {
    expect(functionParams(({ a }: { a: number }) => a)).toBeNull();
  });
});

describe('readTitle', () => {
  test("reads a title's substitutions as written, each with its shape", () => {
    expect(readTitle(siteOf('scenario({ row: { euros } })'))).toEqual([
      { literal: 'Paying ' },
      { substitution: '${euros}', shape: { kind: 'name', text: 'euros' } },
      { literal: ' euros' },
    ]);
  });

  test('reads a conditional and a call, on one line', () => {
    expect(readTitle(siteOf('scenario({ row: { served } })'))).toEqual([
      { literal: 'Held: ' },
      {
        substitution: "${served ? 'yes' : 'no'}",
        shape: { kind: 'phrase', name: 'served', whenTrue: 'yes', whenFalse: 'no' },
      },
      { literal: ', ' },
      { substitution: '${fmt(euros)}', shape: { kind: 'fmt', text: 'euros' } },
    ]);
  });

  test("reads a title through TypeScript's assertions, with its substitutions as written", () => {
    expect(readTitle(siteOf('scenario({ row: { cast'))).toEqual([
      { literal: 'Cast ' },
      { substitution: '${euros as number}', shape: { kind: 'name', text: 'euros' } },
      { literal: ' euros' },
    ]);
  });

  test('reads a title without substitutions as one literal', () => {
    expect(readTitle(siteOf('scenario({ row: {} })'))).toEqual([{ literal: 'A literal' }]);
  });

  test('reads the title where the call is anywhere in the details the test takes', () => {
    expect(readTitle(siteOf('scenario({ row: { noted'))).toEqual([
      { literal: 'Noted ' },
      { substitution: '${euros}', shape: { kind: 'name', text: 'euros' } },
    ]);
    // The body is no detail: the call belongs to what takes it there.
    expect(readTitle(siteOf('scenario({ row: { inner'))).toBeNull();
  });

  test('a title that is no literal, a call outside a test and an unreadable file have none', () => {
    expect(readTitle(siteOf('scenario({ row: rows[0] })'))).toBeNull();
    expect(readTitle(siteOf('scenario({ row: 1 })'))).toBeNull();
    expect(readTitle({ file: fixture + '.missing', line: 1, column: 1 })).toBeNull();
  });
});

describe('stackFrames', () => {
  test("reads a stack's text, innermost first, leaving out what holds no position", () => {
    const stack = [
      'MyError: broke at (somewhere)',
      '    at brew (/app/machine.ts:3:9)',
      '    at async Promise.all (index 0)',
      '    at async Object.run (/app/run.ts:5:1)',
      '    at /app/machine.spec.ts:7:2',
      '    at node:internal/process/task_queues:105:5',
      '    at new Machine (/app/new (copy).ts:1:2)',
    ].join('\n');
    expect(stackFrames(stack)).toEqual([
      { file: '/app/machine.ts', line: 3, column: 9, func: 'brew' },
      { file: '/app/run.ts', line: 5, column: 1, func: 'Object.run' },
      { file: '/app/machine.spec.ts', line: 7, column: 2, func: '' },
      { file: 'node:internal/process/task_queues', line: 105, column: 5, func: '' },
      { file: '/app/new (copy).ts', line: 1, column: 2, func: 'new Machine' },
    ]);
  });
});
