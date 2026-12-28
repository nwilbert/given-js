import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import { type CodeGlossary, codeGlossary, glossary } from '../src/glossary/code.ts';
import { parseCallSiteLine } from '../src/source/call-site.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The report's terms of a glossary exported as `pg`. */
function terms(pg: CodeGlossary) {
  return codeGlossary({ pg }, 'language.ts', root).terms;
}

describe('glossary()', () => {
  test('each method registers its kind and returns a handle reading the name', () => {
    const pg = glossary();
    const guest = pg.actor('Guest', 'Person booking accommodation.');
    const room = pg.workObject('Room');
    const book = pg.activity('book');
    const redeems = pg.term('redeems');
    expect([guest.display, room.display, book.s.display, guest('Alice').display]).toEqual([
      'Guest',
      'Room',
      'books',
      'Alice',
    ]);
    expect(redeems.name).toBe('redeems');
    expect(terms(pg).map((t) => [t.id, t.kind])).toEqual([
      ['guest', 'actor'],
      ['room', 'object'],
      ['book', 'activity'],
      ['redeems', null],
    ]);
  });

  test('A term may be declared before the team has settled its kind', scenario(), () => {
    Given`a ${gj.codeGlossary} that declares "redeems" with \`pg.term\``;
    const pg = glossary();
    pg.term('redeems');
    When`the ${gj.report} takes its ${gj.term.s}`;
    const [redeems] = terms(pg);
    Then`it holds the ${gj.term}, without a kind`;
    expect(redeems).toMatchObject({ canonical: 'redeems', kind: null });
  });

  test('a term records its definition, avoided words and the line that declared it', () => {
    const pg = glossary();
    pg.actor('Guest', 'Person booking accommodation.', { avoid: ['Customer'] });
    const line = (parseCallSiteLine(new Error().stack?.split('\n')[1] ?? '')?.line ?? 0) - 1;
    expect(terms(pg)).toEqual([
      {
        id: 'guest',
        kind: 'actor',
        canonical: 'Guest',
        definition: {
          text: 'Person booking accommodation.',
          parts: [{ value: 'Person booking accommodation.' }],
        },
        source: { relpath: 'test/glossary-code.test.ts', line },
        section: null,
        avoid: ['Customer'],
      },
    ]);
  });

  test('an exact repeat returns the term and keeps its first source', () => {
    const pg = glossary();
    pg.actor('Guest', 'A person.');
    const first = terms(pg)[0]?.source;
    pg.actor('Guest', 'A person.');
    expect(terms(pg)).toHaveLength(1);
    expect(terms(pg)[0]?.source).toEqual(first);
  });

  type Repeat = (pg: CodeGlossary) => unknown;
  test.for<[string, Repeat, string]>([
    ['another kind', (pg) => pg.workObject('Guest', 'A person.'), "kind 'actor', now 'object'"],
    [
      'another definition',
      (pg) => pg.actor('Guest', 'Someone.'),
      "definition 'A person.', now 'Someone.'",
    ],
    ['another name', (pg) => pg.actor('guest', 'A person.'), "name 'Guest', now 'guest'"],
    [
      'other avoided words',
      (pg) => pg.actor('Guest', 'A person.', { avoid: ['Client'] }),
      "avoid [], now ['Client']",
    ],
    [
      'another section and definition',
      (pg) => pg.section('Staff').actor('Guest', undefined),
      "definition 'A person.', now none; section none, now 'Staff'",
    ],
  ])('a repeat with %s conflicts, naming what differs', ([, repeat, differs]) => {
    const pg = glossary();
    pg.actor('Guest', 'A person.');
    expect(() => repeat(pg)).toThrow(
      /^term '(Guest|guest)' \(id 'guest'\) conflicts with its registration at .*glossary-code\.test\.ts:\d+ /,
    );
    expect(() => repeat(pg)).toThrow(` (${differs}).`);
  });

  test('a name without an ASCII letter or digit is refused', () => {
    expect(() => glossary().actor('€')).toThrow(
      "derived id is empty for '€'; provide a name with at least one ASCII alphanumeric character.",
    );
  });

  test('a blank definition is none', () => {
    const pg = glossary();
    pg.actor('Guest', '   ');
    expect(terms(pg)[0]?.definition).toBeNull();
  });

  test('a definition ref may name a term declared later', () => {
    const pg = glossary();
    pg.workObject('Booking', 'A claim on one or more **rooms**.');
    pg.workObject('Room', 'A bookable hotel room.');
    expect(terms(pg)[0]?.definition?.parts).toEqual([
      { value: 'A claim on one or more ' },
      { term_id: 'room', display: 'rooms' },
      { value: '.' },
    ]);
  });
});

describe('sections', () => {
  test('a section carries its name, trimmed, and two of one name merge', () => {
    const pg = glossary();
    pg.section(' Booking ').workObject('Booking');
    pg.section('Booking').activity('confirm');
    pg.section('Booking').term('pending');
    pg.actor('Guest');
    expect(terms(pg).map((t) => [t.canonical, t.section])).toEqual([
      ['Booking', 'Booking'],
      ['confirm', 'Booking'],
      ['pending', 'Booking'],
      ['Guest', null],
    ]);
  });

  test('a section needs a name', () => {
    expect(() => glossary().section('  ')).toThrow('a glossary section needs a name.');
  });
});

describe('avoided words', () => {
  test('entries are trimmed and a repeat is dropped, as names compare', () => {
    const pg = glossary();
    pg.actor('Guest', undefined, { avoid: [' Customer ', 'CUSTOMER (old)', 'E-Mail', 'e mail'] });
    expect(terms(pg)[0]?.avoid).toEqual(['Customer', 'E-Mail']);
  });

  test('an empty entry is refused', () => {
    expect(() => glossary().actor('Guest', undefined, { avoid: [' '] })).toThrow(
      "term 'Guest' has an empty avoid entry.",
    );
  });

  test('a string instead of a list is refused, showing the list', () => {
    const avoid = 'Customer' as unknown as string[];
    expect(() => glossary().actor('Guest', undefined, { avoid })).toThrow(
      "term 'Guest' takes its avoided words as a list, as avoid: ['Customer'].",
    );
  });

  test('a note alone is refused', () => {
    expect(() => glossary().actor('Guest', undefined, { avoid: ['(in partner APIs)'] })).toThrow(
      "avoid entry '(in partner APIs)' has no avoided word.",
    );
  });

  test('an avoided word naming a term is refused, whichever comes first', () => {
    const first = glossary();
    first.actor('Customer');
    expect(() => first.actor('Guest', undefined, { avoid: ['Customers (legacy)'] })).toThrow(
      "avoided word 'Customers' of term 'Guest' names term 'Customer'.",
    );
    const second = glossary();
    second.actor('Guest', undefined, { avoid: ['Customer'] });
    expect(() => second.actor('Customer')).toThrow(
      "avoided word 'Customer' of term 'Guest' names term 'Customer'.",
    );
  });

  test('a term may not avoid its own name', () => {
    expect(() => glossary().actor('Guest', undefined, { avoid: ['guest'] })).toThrow(
      "avoided word 'guest' of term 'Guest' names term 'Guest'.",
    );
  });

  test('two terms may avoid one word', () => {
    const pg = glossary();
    pg.actor('Guest', undefined, { avoid: ['Client'] });
    pg.actor('Organizer', undefined, { avoid: ['Client'] });
    expect(terms(pg).map((t) => t.avoid)).toEqual([['Client'], ['Client']]);
  });
});

describe('codeGlossary', () => {
  test('finds the glossary among the exports', () => {
    const pg = glossary();
    pg.actor('Guest');
    const found = codeGlossary({ pg, Guest: pg.actor('Guest'), other: 1 }, 'language.ts', root);
    expect(found.terms.map((t) => t.id)).toEqual(['guest']);
  });

  test('a module exporting no glossary fails the run', () => {
    expect(() => codeGlossary({ other: 1 }, 'tests/language.ts', root)).toThrow(
      'tests/language.ts exports no glossary(); export const pg = glossary();',
    );
  });

  test('a module exporting two glossaries fails the run', () => {
    expect(() => codeGlossary({ a: glossary(), b: glossary() }, 'language.ts', root)).toThrow(
      'language.ts exports more than one glossary(); a suite has one.',
    );
  });

  test('one glossary exported under two names is one', () => {
    const pg = glossary();
    expect(codeGlossary({ pg, default: pg }, 'language.ts', root).terms).toEqual([]);
  });
});
