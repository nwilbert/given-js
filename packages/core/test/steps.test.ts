import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { term } from '../src/glossary/term.ts';
import type { CapturedCase, CapturedPart } from '../src/capture.ts';
import { fmt, literal } from '../src/printer.ts';
import { enterBody, startTest } from '../src/record/running.ts';
import { finishCurrent, record } from './recorder-support.ts';
import { readWorkerGlossary } from '../src/glossary/read.ts';
import { configure, type StepMirror } from '../src/settings.ts';
import { attach, Given, Then, When } from '../src/record/steps.ts';
import { substitution } from './grouping-support.ts';

function parts(recorded: CapturedCase, index = 0): CapturedPart[] {
  return recorded.steps[index]?.narration.parts ?? [];
}

afterEach(() => {
  finishCurrent();
});

describe('step lines', () => {
  test('a template records its literal parts and each substitution with its expression', () => {
    const euros = 2;
    const recorded = record(() => {
      When`I pay ${euros} €`;
    });
    expect(recorded.steps[0]?.phase).toBe('when');
    expect(parts(recorded)).toEqual([
      { kind: 'literal', value: 'I pay ' },
      substitution('2', 'euros'),
      { kind: 'literal', value: ' €' },
    ]);
  });

  test('a plain string records one literal and no substitutions', () => {
    const recorded = record(() => {
      When('I buy a coffee');
    });
    expect(recorded.steps[0]?.narration).toEqual({
      parts: [{ kind: 'literal', value: 'I buy a coffee' }],
    });
  });

  test('a template without substitutions records no substitutions', () => {
    const recorded = record(() => {
      Given`a coffee machine`;
    });
    expect(recorded.steps[0]?.narration).toEqual({
      parts: [{ kind: 'literal', value: 'a coffee machine' }],
    });
  });

  test('a phrase records the chosen phrase and both phrases', () => {
    const served = false;
    const recorded = record(() => {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- a phrase over a known value
      Then`the coffee ${served ? 'is served' : 'is refused'}`;
    });
    expect(parts(recorded)[1]).toEqual(
      substitution('is refused', 'served', { phrases: { true: 'is served', false: 'is refused' } }),
    );
  });

  test('fmt renders its text under its argument as the expression', () => {
    const price = 2;
    const recorded = record(() => {
      Then`it costs ${fmt(price, { minimumFractionDigits: 2 })}`;
    });
    expect(parts(recorded)[1]).toEqual(substitution('2.00', 'price'));
  });

  test('literal marks the value', () => {
    const name = ' Ann ';
    const recorded = record(() => {
      Given`a guest named ${literal(name)}`;
    });
    expect(parts(recorded)[1]).toEqual(substitution(' Ann ', 'name', { literal: true }));
  });

  test('a substitution naming a row key renders the row value the way the substitution does', () => {
    const recorded = record(
      () => {
        const euros = 4;
        When`I pay ${fmt(euros, { minimumFractionDigits: 1 })}`;
      },
      { euros: 2 },
    );
    expect(parts(recorded)[1]).toEqual(substitution('4.0', 'euros', { rowRendered: '2.0' }));
  });

  test('a substitution named like an Object.prototype member names no row key', () => {
    const recorded = record(
      () => {
        const valueOf = 3;
        When`I pay ${valueOf}`;
      },
      { euros: 2 },
    );
    expect(parts(recorded)[1]).toEqual(substitution('3', 'valueOf'));
  });

  test('a phrase naming a row key renders the row value as its phrase', () => {
    const recorded = record(
      () => {
        const served = false;
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- a phrase over a known value
        Then`the coffee ${served ? 'is served' : 'is refused'}`;
      },
      { served: true },
    );
    expect(parts(recorded)[1]).toEqual(
      substitution('is refused', 'served', {
        phrases: { true: 'is served', false: 'is refused' },
        rowRendered: 'is served',
      }),
    );
  });

  test('a template whose source is not a tagged template records substitutions without expressions', () => {
    const strings = Object.assign(['I pay ', ' €'], { raw: ['I pay ', ' €'] });
    const recorded = record(() => {
      When(strings, 2);
      When(strings, 3);
    });
    expect(parts(recorded, 1)[1]).toEqual(substitution('3', null));
    expect(recorded.unread).toHaveLength(1);
    expect(recorded.unread[0]).toContain('no tagged template at');
  });

  test.for<[unknown, string]>([
    [42, '42'],
    [undefined, 'undefined'],
    [['a guest'], "[ 'a guest' ]"],
    [() => 'a guest', '[Function (anonymous)]'],
  ])('a text that is no string is refused, recorded or not: %s', ([text, got]) => {
    const refusal = `a step's text is a template or a string, as in Given\`a guest\`; got ${got}.`;
    expect(() => {
      Given(text as string);
    }).toThrow(refusal);
    expect(() =>
      record(() => {
        Given(text as string);
      }),
    ).toThrow(refusal);
  });

  test('a step line returns nothing, whatever its phase', () => {
    const tags: ((text: string) => unknown)[] = [Given, When, Then];
    record(() => {
      for (const tag of tags) expect(tag('a step')).toBeUndefined();
    });
  });

  test('warns once for a step outside any test', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    When`nobody records this`;
    When`nor this`;
    expect(emit).toHaveBeenCalledTimes(1);
    expect(String(emit.mock.calls[0]?.[0])).toContain('outside any test');
    emit.mockRestore();
  });

  test('a step in a test without scenario records nothing and warns', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    startTest({ testId: 'plain', name: 'a plain test', scenario: false, row: null });
    When`I buy`;
    expect(finishCurrent()).toBeNull();
    expect(String(emit.mock.calls[0]?.[0])).toContain('test "a plain test" is without scenario');
    emit.mockRestore();
  });
});

describe('a function that narrates', () => {
  test('records its steps among its caller’s, its substitutions naming its parameters', () => {
    const insertCoins = (amount: number) => {
      When`I insert ${amount} coins`;
      return amount * 2;
    };
    const recorded = record(() => {
      Given`a machine`;
      const credit = insertCoins(3);
      Then`it holds ${credit}`;
    });
    expect(recorded.steps.map((s) => s.phase)).toEqual(['given', 'when', 'then']);
    expect(parts(recorded, 1)[1]).toEqual(substitution('3', 'amount'));
  });
});

describe('attach', () => {
  test('a string attaches as text, anything else as JSON', () => {
    const recorded = record(() => {
      Then`the receipt`;
      attach('Receipt', 'x');
      attach('State', { a: 1 });
    });
    expect(recorded.steps[0]?.attachments).toEqual([
      { label: 'Receipt', content: 'x', contentType: 'text' },
      { label: 'State', content: '{\n  "a": 1\n}', contentType: 'json' },
    ]);
  });

  test('a bigint or a cycle never fails the test', () => {
    const cyclic: Record<string, unknown> = { n: 10n };
    cyclic.self = cyclic;
    const recorded = record(() => {
      Then`the state`;
      attach('State', cyclic);
    });
    expect(recorded.steps[0]?.attachments[0]).toEqual({
      label: 'State',
      content: '{\n  "n": "10",\n  "self": "[Circular]"\n}',
      contentType: 'json',
    });
  });

  test('an object attached twice side by side is no cycle', () => {
    const shared = { cups: 1 };
    const recorded = record(() => {
      Then`the state`;
      attach('State', { a: shared, b: shared });
    });
    expect(recorded.steps[0]?.attachments).toEqual([
      {
        label: 'State',
        content: JSON.stringify({ a: shared, b: shared }, null, 2),
        contentType: 'json',
      },
    ]);
  });

  test('outside any test it does nothing', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    expect(() => {
      attach('State', 'x');
    }).not.toThrow();
    emit.mockRestore();
  });

  test('a label is plain text', () => {
    startTest({ testId: 'label', name: 'label', scenario: true, row: null });
    enterBody();
    Then`a label`;
    expect(() => {
      attach(1 as unknown as string, 'x');
    }).toThrow('attachment labels are plain text');
  });
});

describe('term refs', () => {
  const Pg = { Guest: term('Guest'), Room: term('Room') };

  test('a term substitution records the term and how it reads', () => {
    const recorded = record(() => {
      Given`${Pg.Guest} books a ${Pg.Room.l}`;
      When`${Pg.Guest('Alice')} arrives`;
    });
    expect(parts(recorded)[0]).toEqual({
      kind: 'term',
      name: 'Guest',
      display: 'Guest',
      expression: 'Pg.Guest',
    });
    expect(parts(recorded)[2]).toEqual({
      kind: 'term',
      name: 'Room',
      display: 'room',
      expression: 'Pg.Room.l',
    });
    expect(parts(recorded, 1)[0]).toMatchObject({ kind: 'term', name: 'Guest', display: 'Alice' });
  });

  test('a term the configured glossary lacks raises in the step', () => {
    const file = fileURLToPath(new URL('fixtures/glossary/table/GLOSSARY.md', import.meta.url));
    configure({
      glossary: readWorkerGlossary({ file, format: 'table', avoidColumn: 'Avoid' }, process.cwd()),
    });
    const Stale = term('Guestt');
    startTest({ testId: 'stale', name: 'stale', scenario: true, row: null });
    enterBody();
    try {
      expect(() => {
        Given`${Stale} arrives`;
      }).toThrow(`Stale names no term of ${file}.`);
    } finally {
      configure({});
    }
  });

  test('a glossary the adapter could not read raises in the step that names a term', () => {
    const file = fileURLToPath(new URL('fixtures/glossary/MISSING.md', import.meta.url));
    const glossary = readWorkerGlossary({ file, format: 'table' }, process.cwd());
    expect(glossary).toEqual({ file, unreadable: `glossary file not found: ${file}.` });
    configure({ glossary });
    startTest({ testId: 'unread', name: 'unread', scenario: true, row: null });
    enterBody();
    try {
      expect(() => {
        Given`${term('Guest')} arrives`;
      }).toThrow(`glossary file not found: ${file}.`);
    } finally {
      configure({});
    }
  });
});

describe('a span around a substitution', () => {
  const REST =
    'but Markdown is read only in the text around a value, placeholder or term ref, so that span would not render. Keep the span within the text beside it, or drop its markers.';

  test('is refused in a step, naming the substitution as written', () => {
    const n = 3;
    expect(() =>
      record(() => {
        When`I buy **${n}** coffees`;
      }),
    ).toThrow(`the step "I buy **\${n}** coffees" puts \${n} in bold, ${REST}`);
  });

  test('is refused around a term ref in italics', () => {
    const guest = term('Guest');
    expect(() =>
      record(() => {
        Given`*${guest}* arrives`;
      }),
    ).toThrow('puts ${guest} in italics');
  });

  test('is refused in a code span', () => {
    const command = 'brew';
    expect(() =>
      record(() => {
        When`I run \`${command}\``;
      }),
    ).toThrow('puts ${command} in a code span');
  });

  test('is refused around a substitution whose source is unread, shown as ${…}', () => {
    const strings = Object.assign(['*I pay ', '*'], { raw: ['*I pay ', '*'] });
    expect(() =>
      record(() => {
        When(strings, 2);
      }),
    ).toThrow('the step "*I pay ${…}*"');
  });

  test('is fine within the text beside a substitution', () => {
    const n = 3;
    const recorded = record(() => {
      When`I buy ${n} **fresh** coffees`;
    });
    expect(parts(recorded)).toEqual([
      { kind: 'literal', value: 'I buy ' },
      substitution('3', 'n'),
      { kind: 'literal', value: ' **fresh** coffees' },
    ]);
  });
});

describe('a step mirror', () => {
  const titles: string[] = [];
  const lines: (number | undefined)[] = [];
  const mirror: StepMirror = (title, site) => {
    titles.push(title);
    lines.push(site?.line);
  };

  beforeEach(() => {
    titles.length = 0;
    lines.length = 0;
    configure({ mirror });
  });

  afterEach(() => {
    configure({});
  });

  test('is told each step line, with its phase, text and own line', () => {
    const euros = 1;
    record(() => {
      Given`a machine`;
      When`I pay ${euros} €`;
      Then`it refuses`;
    });
    expect(titles).toEqual(['Given a machine', 'When I pay 1 €', 'Then it refuses']);
    const [first = 0] = lines;
    expect(lines).toEqual([first, first + 1, first + 2]);
    expect(first).toBeGreaterThan(0);
  });

  test('is told the own line of a step line in a loop, and of one written as a string', () => {
    record(() => {
      for (const euros of [1, 2]) When`I pay ${euros} €`;
      Given('a cup');
    });
    expect(titles).toEqual(['When I pay 1 €', 'When I pay 2 €', 'Given a cup']);
    const [first = 0] = lines;
    expect(lines).toEqual([first, first, first + 1]);
  });

  test('a refused step line is not mirrored', () => {
    startTest({ testId: 'steps', name: 'steps', scenario: true, row: null });
    expect(() => {
      When`I pay`;
    }).toThrow('before the test body');
    expect(titles).toEqual([]);
  });
});
