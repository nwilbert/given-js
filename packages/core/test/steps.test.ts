import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { term } from '../src/glossary/term.ts';
import type { CallSite, CapturedCase, CapturedPart } from '../src/capture.ts';
import type { Phase } from '../src/schema.ts';
import { fmt, literal } from '../src/printer.ts';
import { enterBody, startTest } from '../src/record/recorder.ts';
import { finishCurrent } from './recorder-support.ts';
import { readWorkerGlossary } from '../src/glossary/read.ts';
import { configure, type StepMirror } from '../src/settings.ts';
import { attach, Given, Then, When } from '../src/record/steps.ts';
import { substitution } from './grouping-support.ts';

function record(body: () => void, row: Record<string, unknown> | null = null): CapturedCase {
  startTest({ testId: 'steps', name: 'steps', scenario: true, row });
  enterBody();
  body();
  const recorded = finishCurrent();
  if (!recorded) throw new Error('nothing recorded');
  return recorded;
}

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

  test('When…Then records both steps', () => {
    const recorded = record(() => {
      When`a customer tries to buy`.Then`the machine reports it is sold out`;
    });
    expect(recorded.steps.map((s) => s.phase)).toEqual(['when', 'then']);
    expect(recorded.unread).toEqual([]);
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

describe('helpers', () => {
  const insertCoins = When.helper('I insert {amount} coins', (amount: number) => amount * 2);

  test('a helper call records its text with the argument and returns its result', () => {
    let result = 0;
    const recorded = record(() => {
      result = insertCoins(3);
    });
    expect(result).toBe(6);
    expect(parts(recorded)).toEqual([
      { kind: 'literal', value: 'I insert ' },
      substitution('3', 'amount'),
      { kind: 'literal', value: ' coins' },
    ]);
  });

  test('doubled braces in its text are literal braces', () => {
    const shown = When.helper('I see {{amount}} as {amount}', (amount: number) => amount);
    const recorded = record(() => {
      shown(3);
    });
    expect(parts(recorded)).toEqual([
      { kind: 'literal', value: 'I see {amount} as ' },
      substitution('3', 'amount'),
    ]);
  });

  test('outside any test it only calls its function', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    expect(insertCoins(4)).toBe(8);
    emit.mockRestore();
  });

  test('a placeholder naming no parameter throws when the helper is defined', () => {
    expect(() => When.helper('I insert {coins}', (amount: number) => amount)).toThrow(
      'When.helper: {coins} names no parameter of the function',
    );
  });

  test('a destructured parameter throws when the helper is defined', () => {
    expect(() =>
      When.helper('I insert {amount}', ({ amount }: { amount: number }) => amount),
    ).toThrow('destructured');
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
    expect(JSON.parse(recorded.steps[0]?.attachments[0]?.content ?? '')).toEqual({
      a: { cups: 1 },
      b: { cups: 1 },
    });
  });

  test('outside any test it does nothing', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    expect(() => {
      attach('State', 'x');
    }).not.toThrow();
    emit.mockRestore();
  });

  test('bytes are refused until image attachments arrive', () => {
    startTest({ testId: 'bytes', name: 'bytes', scenario: true, row: null });
    enterBody();
    Then`a screenshot`;
    expect(() => {
      attach('Screen', new Uint8Array([1]));
    }).toThrow('images');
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

  test('a helper argument that is a term records a term part', () => {
    const greet = When.helper('I greet {guest}', (guest: unknown) => guest);
    const recorded = record(() => {
      greet(Pg.Guest);
    });
    expect(parts(recorded)[1]).toEqual({
      kind: 'term',
      name: 'Guest',
      display: 'Guest',
      expression: 'guest',
    });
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

  test("is refused in a helper's text when the helper is defined", () => {
    expect(() => When.helper('I insert **{amount}** coins', (amount: number) => amount)).toThrow(
      `When.helper's text "I insert **{amount}** coins" puts {amount} in bold, ${REST}`,
    );
  });
});

describe('a step mirror', () => {
  const titles: string[] = [];
  const lines: (number | undefined)[] = [];
  const mirror: StepMirror = {
    line(_phase, title, site) {
      titles.push(title);
      lines.push(site?.line);
    },
    async helper<T>(
      _phase: Phase,
      title: string,
      site: CallSite | null,
      fn: () => T,
    ): Promise<Awaited<T>> {
      titles.push(`[${title}`);
      lines.push(site?.line);
      const result = await fn();
      titles.push(']');
      return result;
    },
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
      When`I pay ${euros} €`.Then`it refuses`;
    });
    expect(titles).toEqual(['Given a machine', 'When I pay 1 €', 'Then it refuses']);
    const [first = 0] = lines;
    expect(lines).toEqual([first, first + 1, first + 1]);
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

  test('runs a helper inside its step, which returns a promise whatever the function returns', async () => {
    startTest({ testId: 'steps', name: 'steps', scenario: true, row: null });
    enterBody();
    const pay = When.helper('I pay {euros} €', (euros: number) => {
      When`I insert ${euros} coins`;
      return euros * 2;
    });
    const paid = pay(2) as unknown;
    expect(paid).toBeInstanceOf(Promise);
    expect(await paid).toBe(4);
    expect(titles).toEqual(['[When I pay 2 €', 'When I insert 2 coins', ']']);
    expect(lines[0]).toBeGreaterThan(0);
    expect(finishCurrent()?.steps[0]?.children).toHaveLength(1);
  });

  test('a helper that throws, or is refused, rejects', async () => {
    const broken = Given.helper('a broken machine', () => {
      throw new Error('broken');
    }) as unknown as () => Promise<void>;
    await expect(broken()).rejects.toThrow('broken');
    expect(titles).toEqual([]);
    startTest({ testId: 'steps', name: 'steps', scenario: true, row: null });
    const early = When.helper('I pay', () => undefined) as unknown as () => Promise<void>;
    await expect(early()).rejects.toThrow('before the test body');
    expect(titles).toEqual([]);
  });

  test('a refused step line is not mirrored', () => {
    startTest({ testId: 'steps', name: 'steps', scenario: true, row: null });
    expect(() => When`I pay`).toThrow('before the test body');
    expect(titles).toEqual([]);
  });
});
