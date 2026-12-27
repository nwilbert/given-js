import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { TitlePiece } from '../src/capture.ts';
import { parseTitle, shownParts } from '../src/grouping/title.ts';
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

  test('reads a key as Vitest does, with non-ASCII letters and $', () => {
    expect(placeheld('Größe $größe, $a$b!', ['größe', 'a$b'])).toEqual([
      { kind: 'literal', value: 'Größe ' },
      { kind: 'slot', token: '$größe', name: 'größe', phrases: null },
      { kind: 'literal', value: ', ' },
      { kind: 'slot', token: '$a$b', name: 'a$b', phrases: null },
      { kind: 'literal', value: '!' },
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
    Given`a ${gj.parameterizedScenario} whose only ${gj.rowKey} is euros`;
    const rowKeys = ['euros'];
    When`its ${gj.scenarioTitle}, "Paying $cents", is read`;
    Then`the run fails, naming the ${gj.titleToken} and the ${gj.rowKey.s} there are`;
    expect(() => placeheld('Paying $cents', rowKeys)).toThrow(
      '$cents in the title "Paying $cents" names no row key (euros).',
    );
  });

  test('leaves a lone $ and braces as written', () => {
    expect(placeheld('costs $ 2 {@Guest} {{x}} {served:a|b}', ['served'])).toEqual([
      { kind: 'literal', value: 'costs $ 2 {@Guest} {{x}} {served:a|b}' },
    ]);
  });
});

const guest: TitlePiece = {
  substitution: '${terms.guest}',
  term: { name: 'Guest', display: 'guest' },
};

describe('a term ref in a title', () => {
  test('is a part of its own, in a grouped scenario’s title and in one shown on its own', () => {
    const parts = [
      { kind: 'literal', value: 'A ' },
      { kind: 'term', name: 'Guest', display: 'guest' },
      { kind: 'literal', value: ' books a **room**' },
    ];
    const pieces = [{ literal: 'A ' }, guest, { literal: ' books' }, { literal: ' a **room**' }];
    expect(substituted(pieces, [])).toEqual(parts);
    expect(shownParts(pieces)).toEqual(parts);
  });
});

describe('a span around a placeholder or a term ref', () => {
  test("is refused in a grouped scenario's title", () => {
    expect(() => placeheld('Brew **$cupSize** ml', ['cupSize'])).toThrow(
      'the title "Brew **$cupSize** ml" puts $cupSize in bold, but Markdown is read only in the text around a value, placeholder or term ref',
    );
  });

  test("is refused around a term ref in a plain scenario's title", () => {
    expect(() => shownParts([{ literal: 'A *' }, guest, { literal: '* books' }])).toThrow(
      'the title "A *guest* books" puts ${terms.guest} in italics',
    );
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

  test("leaves Vitest's placeholders as text", () => {
    expect(substituted([{ literal: '$euros {x}' }], ['euros'])).toEqual([
      { kind: 'literal', value: '$euros {x}' },
    ]);
  });

  test('a substitution naming no row key fails the run', () => {
    const total: TitlePiece = { substitution: '${total}', shape: { kind: 'name', text: 'total' } };
    expect(() => substituted([{ literal: 'Paying ' }, total], ['euros'])).toThrow(
      '${total} in the title "Paying ${total}" names no row key (euros). A title\'s substitution is a row key as a bare name, a conditional on one that words a Boolean, or a term handle.',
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
