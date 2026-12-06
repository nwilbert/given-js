import { describe, expect, test } from 'vitest';
import { parseShownTitle, parseTitle } from '../src/grouping/title.ts';

describe('parseTitle', () => {
  test('reads $name as a slot', () => {
    expect(parseTitle('Paying $euros €', ['euros'])).toEqual([
      { kind: 'literal', value: 'Paying ' },
      { kind: 'slot', name: 'euros', phrases: null },
      { kind: 'literal', value: ' €' },
    ]);
  });

  test('reads a camelCase key', () => {
    expect(parseTitle('Brew $cupSize ml', ['cupSize'])).toEqual([
      { kind: 'literal', value: 'Brew ' },
      { kind: 'slot', name: 'cupSize', phrases: null },
      { kind: 'literal', value: ' ml' },
    ]);
  });

  test('reads {name:a|b} as a phrased slot', () => {
    expect(parseTitle('the coffee {served:is served|is refused}', ['served'])).toEqual([
      { kind: 'literal', value: 'the coffee ' },
      { kind: 'slot', name: 'served', phrases: { true: 'is served', false: 'is refused' } },
    ]);
  });

  test('reads doubled braces as braces', () => {
    expect(parseTitle('{{literal}} braces', [])).toEqual([
      { kind: 'literal', value: '{literal} braces' },
    ]);
  });

  test('stops a $name at the first character a key cannot hold', () => {
    expect(parseTitle('$euros.amount', ['euros'])).toEqual([
      { kind: 'slot', name: 'euros', phrases: null },
      { kind: 'literal', value: '.amount' },
    ]);
  });

  test('a token naming no row key fails the run', () => {
    expect(() => parseTitle('Paying $cents', ['euros'])).toThrow(
      'Given.js: $cents in the title "Paying $cents" names no row key (euros).',
    );
    expect(() => parseTitle('the coffee {hot:hot|iced}', ['served'])).toThrow(
      'Given.js: {hot:hot|iced} in the title "the coffee {hot:hot|iced}" names no row key (served).',
    );
  });

  test('two equal phrases fail the run', () => {
    expect(() => parseTitle('{served:yes|yes}', ['served'])).toThrow(
      'words true and false the same',
    );
  });

  test('leaves a lone $ and other braces as written', () => {
    expect(parseTitle('costs $ 2 {not a token}', [])).toEqual([
      { kind: 'literal', value: 'costs $ 2 {not a token}' },
    ]);
  });
});

describe('parseShownTitle', () => {
  test("reads a phrase token by the case's Boolean, and leaves it as written otherwise", () => {
    const title = 'The coffee {served:is served|is refused}';
    expect(parseShownTitle(title, { served: false })).toEqual([
      { kind: 'literal', value: 'The coffee is refused' },
    ]);
    expect(parseShownTitle(title, { served: 'yes' })).toEqual([{ kind: 'literal', value: title }]);
  });
});

describe('term tokens', () => {
  test('read {@Term}, its .l and .s forms and another form', () => {
    expect(parseTitle('{@Guest} books {@Room.l.s} under {@Guest:Alice}', [])).toEqual([
      { kind: 'term', name: 'Guest', display: 'Guest' },
      { kind: 'literal', value: ' books ' },
      { kind: 'term', name: 'Room', display: 'rooms' },
      { kind: 'literal', value: ' under ' },
      { kind: 'term', name: 'Guest', display: 'Alice' },
    ]);
  });

  test('read a multi-word term', () => {
    expect(parseTitle('{@Cancellation Policy} applies', [])).toEqual([
      { kind: 'term', name: 'Cancellation Policy', display: 'Cancellation Policy' },
      { kind: 'literal', value: ' applies' },
    ]);
  });
});

describe('a span around a token', () => {
  test("is refused in a grouped scenario's title", () => {
    expect(() => parseTitle('Brew **$cupSize** ml', ['cupSize'])).toThrow(
      'Given.js: the title "Brew **$cupSize** ml" puts $cupSize in bold, but Markdown is read only in the text around a value, placeholder or term ref',
    );
  });

  test("is refused around a term token in a plain scenario's title", () => {
    expect(() => parseShownTitle('A *{@Guest}* books', null)).toThrow(
      'Given.js: the title "A *{@Guest}* books" puts {@Guest} in italics',
    );
  });

  test('is fine within the text beside a token', () => {
    expect(parseShownTitle('A {@Guest} books a **room**', null)).toEqual([
      { kind: 'literal', value: 'A ' },
      { kind: 'term', name: 'Guest', display: 'Guest' },
      { kind: 'literal', value: ' books a **room**' },
    ]);
  });
});
