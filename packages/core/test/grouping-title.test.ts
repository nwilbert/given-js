import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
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

  test('reads a key as Vitest does, with non-ASCII letters and $', () => {
    expect(parseTitle('Größe $größe, $a$b!', ['größe', 'a$b'])).toEqual([
      { kind: 'literal', value: 'Größe ' },
      { kind: 'slot', name: 'größe', phrases: null },
      { kind: 'literal', value: ', ' },
      { kind: 'slot', name: 'a$b', phrases: null },
      { kind: 'literal', value: '!' },
    ]);
    expect(parseTitle('{heiß:heiß|kalt}', ['heiß'])).toEqual([
      { kind: 'slot', name: 'heiß', phrases: { true: 'heiß', false: 'kalt' } },
    ]);
  });

  test('a property path fails the run, a dot right after a key included', () => {
    expect(() => parseTitle('$order.total', ['order'])).toThrow(
      '$order.total in the title "$order.total" reads a property path',
    );
    expect(() => parseTitle('Paying $euros.', ['euros'])).toThrow(
      '$euros. in the title "Paying $euros." reads a property path',
    );
  });

  test('a token naming no row key fails the run', scenario(), () => {
    Given`a ${Gj['Parameterized scenario'].l} whose only ${Gj['Row key'].l} is euros`;
    When`its ${Gj['Scenario title'].l} holds the ${Gj['Title token'].l} $cents`;
    Then`the run fails, naming the token and the ${Gj['Row key'].l.s} there are`;
    expect(() => parseTitle('Paying $cents', ['euros'])).toThrow(
      '$cents in the title "Paying $cents" names no row key (euros).',
    );
    Then`a ${Gj['Boolean phrase']} token naming no ${Gj['Row key'].l} fails the run alike`;
    expect(() => parseTitle('the coffee {hot:hot|iced}', ['served'])).toThrow(
      '{hot:hot|iced} in the title "the coffee {hot:hot|iced}" names no row key (served).',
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
      'the title "Brew **$cupSize** ml" puts $cupSize in bold, but Markdown is read only in the text around a value, placeholder or term ref',
    );
  });

  test("is refused around a term token in a plain scenario's title", () => {
    expect(() => parseShownTitle('A *{@Guest}* books', null)).toThrow(
      'the title "A *{@Guest}* books" puts {@Guest} in italics',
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
