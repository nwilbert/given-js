import { describe, expect, test } from 'vitest';
import { Given, scenario, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { TitlePiece } from '../src/capture.ts';
import { parseShownTitle, parseTitle } from '../src/grouping/title.ts';
import { withPlaceholders } from '../src/title-tokens.ts';

/** A Vitest title, read as Vitest's are. */
const placeheld = (title: string, rowKeys: string[]) =>
  parseTitle(withPlaceholders([{ literal: title }]), rowKeys);
const substituted = (pieces: TitlePiece[], rowKeys: string[]) => parseTitle(pieces, rowKeys);

describe('a title with placeholders', () => {
  test('reads $name as a slot', () => {
    expect(placeheld('Paying $euros €', ['euros'])).toEqual([
      { kind: 'literal', value: 'Paying ' },
      { kind: 'slot', token: '$euros', name: 'euros', phrases: null },
      { kind: 'literal', value: ' €' },
    ]);
  });

  test('reads a camelCase key', () => {
    expect(placeheld('Brew $cupSize ml', ['cupSize'])).toEqual([
      { kind: 'literal', value: 'Brew ' },
      { kind: 'slot', token: '$cupSize', name: 'cupSize', phrases: null },
      { kind: 'literal', value: ' ml' },
    ]);
  });

  test('reads {name:a|b} as a phrased slot', () => {
    expect(placeheld('the coffee {served:is served|is refused}', ['served'])).toEqual([
      { kind: 'literal', value: 'the coffee ' },
      {
        kind: 'slot',
        token: '{served:is served|is refused}',
        name: 'served',
        phrases: { true: 'is served', false: 'is refused' },
      },
    ]);
  });

  test('reads doubled braces as braces', () => {
    expect(placeheld('{{literal}} braces', [])).toEqual([
      { kind: 'literal', value: '{literal} braces' },
    ]);
  });

  test('reads a key as Vitest does, with non-ASCII letters and $', () => {
    expect(placeheld('Größe $größe, $a$b!', ['größe', 'a$b'])).toEqual([
      { kind: 'literal', value: 'Größe ' },
      { kind: 'slot', token: '$größe', name: 'größe', phrases: null },
      { kind: 'literal', value: ', ' },
      { kind: 'slot', token: '$a$b', name: 'a$b', phrases: null },
      { kind: 'literal', value: '!' },
    ]);
    expect(placeheld('{heiß:heiß|kalt}', ['heiß'])).toEqual([
      {
        kind: 'slot',
        token: '{heiß:heiß|kalt}',
        name: 'heiß',
        phrases: { true: 'heiß', false: 'kalt' },
      },
    ]);
  });

  test('a property path fails the run, a dot right after a key included', () => {
    expect(() => placeheld('$order.total', ['order'])).toThrow(
      '$order.total in the title "$order.total" reads a property path',
    );
    expect(() => placeheld('Paying $euros.', ['euros'])).toThrow(
      '$euros. in the title "Paying $euros." reads a property path',
    );
  });

  test('A title token that names no row key fails the run', scenario(), () => {
    Given`a ${Gj['Parameterized scenario'].l} whose only ${Gj['Row key'].l} is euros`;
    const rowKeys = ['euros'];
    When`its ${Gj['Scenario title'].l}, "Paying $cents", is read`
      .Then`the run fails, naming the ${Gj['Title token'].l} and the ${Gj['Row key'].l.s} there are`;
    expect(() => placeheld('Paying $cents', rowKeys)).toThrow(
      '$cents in the title "Paying $cents" names no row key (euros).',
    );
  });

  test('a phrase token naming no row key fails the run alike', () => {
    expect(() => placeheld('the coffee {hot:hot|iced}', ['served'])).toThrow(
      '{hot:hot|iced} in the title "the coffee {hot:hot|iced}" names no row key (served).',
    );
  });

  test('two equal phrases fail the run', () => {
    expect(() => placeheld('{served:yes|yes}', ['served'])).toThrow(
      'words true and false the same',
    );
  });

  test('leaves a lone $ and other braces as written', () => {
    expect(placeheld('costs $ 2 {not a token}', [])).toEqual([
      { kind: 'literal', value: 'costs $ 2 {not a token}' },
    ]);
  });
});

describe('parseShownTitle', () => {
  test("reads a phrase token by the case's Boolean, and leaves it as written otherwise", () => {
    const title = 'The coffee {served:is served|is refused}';
    expect(parseShownTitle(title, { served: false })).toEqual({
      parts: [{ kind: 'literal', value: 'The coffee is refused' }],
      phrases: [{ true: 'is served', false: 'is refused' }],
    });
    expect(parseShownTitle(title, { served: 'yes' })).toEqual({
      parts: [{ kind: 'literal', value: title }],
      phrases: [],
    });
  });
});

describe('term tokens', () => {
  test('read {@Term}, its .l and .s forms and another form', () => {
    expect(placeheld('{@Guest} books {@Room.l.s} under {@Guest:Alice}', [])).toEqual([
      { kind: 'term', name: 'Guest', display: 'Guest' },
      { kind: 'literal', value: ' books ' },
      { kind: 'term', name: 'Room', display: 'rooms' },
      { kind: 'literal', value: ' under ' },
      { kind: 'term', name: 'Guest', display: 'Alice' },
    ]);
  });

  test('read a multi-word term', () => {
    expect(placeheld('{@Cancellation Policy} applies', [])).toEqual([
      { kind: 'term', name: 'Cancellation Policy', display: 'Cancellation Policy' },
      { kind: 'literal', value: ' applies' },
    ]);
  });
});

describe('a span around a token', () => {
  test("is refused in a grouped scenario's title", () => {
    expect(() => placeheld('Brew **$cupSize** ml', ['cupSize'])).toThrow(
      'the title "Brew **$cupSize** ml" puts $cupSize in bold, but Markdown is read only in the text around a value, placeholder or term ref',
    );
  });

  test("is refused around a term token in a plain scenario's title", () => {
    expect(() => parseShownTitle('A *{@Guest}* books', null)).toThrow(
      'the title "A *{@Guest}* books" puts {@Guest} in italics',
    );
  });

  test('is fine within the text beside a token', () => {
    expect(parseShownTitle('A {@Guest} books a **room**', null).parts).toEqual([
      { kind: 'literal', value: 'A ' },
      { kind: 'term', name: 'Guest', display: 'Guest' },
      { kind: 'literal', value: ' books a **room**' },
    ]);
  });
});

describe('a title with substitutions', () => {
  const euros: TitlePiece = { substitution: '${euros}', shape: { kind: 'name', text: 'euros' } };
  const served = (whenTrue: string, whenFalse: string): TitlePiece => ({
    substitution: `\${served ? '${whenTrue}' : '${whenFalse}'}`,
    shape: { kind: 'phrase', name: 'served', whenTrue, whenFalse },
  });

  test('reads a substitution naming a row key as a slot', () => {
    expect(substituted([{ literal: 'Paying ' }, euros, { literal: ' €' }], ['euros'])).toEqual([
      { kind: 'literal', value: 'Paying ' },
      { kind: 'slot', token: '${euros}', name: 'euros', phrases: null },
      { kind: 'literal', value: ' €' },
    ]);
  });

  test('reads a conditional on a row key as a phrased slot', () => {
    expect(
      substituted([{ literal: 'It ' }, served('is served', 'is refused')], ['served']),
    ).toEqual([
      { kind: 'literal', value: 'It ' },
      {
        kind: 'slot',
        token: "${served ? 'is served' : 'is refused'}",
        name: 'served',
        phrases: { true: 'is served', false: 'is refused' },
      },
    ]);
    expect(() => substituted([served('pays', 'pays')], ['served'])).toThrow(
      'words true and false the same',
    );
  });

  test("reads term tokens and doubled braces, and leaves Vitest's placeholders as text", () => {
    const title = '{@Guest.l} {{x}} $euros {served:a|b}';
    expect(substituted([{ literal: title }], ['euros', 'served'])).toEqual([
      { kind: 'term', name: 'Guest', display: 'guest' },
      { kind: 'literal', value: ' {x} $euros {served:a|b}' },
    ]);
  });

  test('a substitution naming no row key fails the run', () => {
    const total: TitlePiece = { substitution: '${total}', shape: { kind: 'name', text: 'total' } };
    expect(() => substituted([{ literal: 'Paying ' }, total], ['euros'])).toThrow(
      '${total} in the title "Paying ${total}" names no row key (euros).',
    );
    const formatted: TitlePiece = {
      substitution: '${fmt(euros)}',
      shape: { kind: 'fmt', text: 'euros' },
    };
    expect(() => substituted([formatted], ['euros'])).toThrow('names no row key (euros)');
    expect(() => substituted([served('a', 'b')], ['euros'])).toThrow('names no row key');
  });

  test('a Markdown span around a substitution is refused', () => {
    expect(() => substituted([{ literal: '**' }, euros, { literal: '**' }], ['euros'])).toThrow(
      'puts ${euros} in bold',
    );
  });
});
