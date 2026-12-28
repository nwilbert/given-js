import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import { isTerm, term } from '../src/glossary/term.ts';
import { derivedId, lForm, nameKey, nameKeys, sForm } from '../src/glossary/text.ts';

describe('the text rules', () => {
  test.for([
    ['room', 'rooms'],
    ['book', 'books'],
    ['bus', 'buses'],
    ['box', 'boxes'],
    ['watch', 'watches'],
    ['wish', 'wishes'],
    ['category', 'categories'],
    ['key', 'keys'],
    ['buy', 'buys'],
    ['booking request', 'booking requests'],
    ['API', 'APIs'],
    ['SMS', 'SMSs'],
    ['Y', 'Ys'],
  ] as const)('sForm(%s) is %s', ([word, plural]) => {
    expect(sForm(word)).toBe(plural);
  });

  test.for([
    ['Guest', 'guest'],
    ['Cancellation Policy', 'cancellation policy'],
    ['LLM', 'LLM'],
    ['Plan B', 'plan B'],
    ['iPhone', 'iPhone'],
    ['E-Mail', 'e-mail'],
  ] as const)('lForm(%s) is %s', ([name, lowered]) => {
    expect(lForm(name)).toBe(lowered);
  });

  test('derivedId folds every run of other characters to one dash', () => {
    expect(derivedId('Markdown glossary')).toBe('markdown-glossary');
    expect(derivedId('Cancellation Policy')).toBe('cancellation-policy');
    expect(derivedId('€')).toBeNull();
    expect(derivedId('K')).toBe('k');
  });

  test('nameKeys spell the name and the S-form of it and of its lowercase', () => {
    expect(nameKeys('Room')).toEqual(new Set(['room', 'rooms']));
    expect(nameKeys('Policy')).toEqual(new Set(['policy', 'policies']));
    expect(nameKeys('SMS')).toEqual(new Set(['sms', 'smss', 'smses']));
    expect(nameKey(' Term\n  REF ')).toBe('term ref');
    expect(nameKey('Check-in:')).toBe('check in:');
  });
});

describe('term handles', () => {
  const Guest = term('Guest');

  test('a handle reads as its name', () => {
    expect(isTerm(Guest)).toBe(true);
    expect(Guest.name).toBe('Guest');
    expect(Guest.display).toBe('Guest');
    expect(String(Guest)).toBe('Guest');
  });

  test(
    'A term handle reads its term lowercased with `.l` and in its S-form with `.s`',
    scenario(),
    () => {
      Given`the ${gj.termHandle} of the ${gj.term} Guest`;
      const handle = term('Guest');
      When`a ${gj.step} names it as \`.l\`, \`.s\` and \`.l.s\``;
      const forms = [handle.l, handle.s, handle.l.s];
      Then`they read guest, Guests and guests, the ${gj.SForm} adding the -s`;
      expect(forms.map((form) => form.display)).toEqual(['guest', 'Guests', 'guests']);
      Then`each still refers to the ${gj.term} Guest`;
      expect(forms.map((form) => form.name)).toEqual(['Guest', 'Guest', 'Guest']);
    },
  );

  test('a handle with a reading of its own keeps its term, its forms and its call', () => {
    const guest = term('Guest', 'guest');
    expect([guest.name, guest.display, String(guest)]).toEqual(['Guest', 'guest', 'guest']);
    expect([guest.s.name, guest.s.display]).toEqual(['Guest', 'guests']);
    expect([guest('Alice').name, guest('Alice').display]).toEqual(['Guest', 'Alice']);
  });

  test('a call reads the term as another form', () => {
    const alice = Guest('Alice');
    expect(isTerm(alice)).toBe(true);
    expect([alice.name, alice.display]).toEqual(['Guest', 'Alice']);
  });

  test.for<[unknown, string]>([
    [42, '42'],
    [undefined, 'undefined'],
  ])('a call with anything but a string is refused: %s', ([display, got]) => {
    expect(() => Guest(display as string)).toThrow(
      `the term 'Guest' reads as a string; got ${got}.`,
    );
  });

  test('a handle with a reading that is no string is refused', () => {
    expect(() => term('Guest', 42 as unknown as string)).toThrow(
      "the term 'Guest' reads as a string; got 42.",
    );
  });

  test('other values are no terms', () => {
    expect(isTerm('Guest')).toBe(false);
    expect(isTerm(() => 'Guest')).toBe(false);
  });
});
