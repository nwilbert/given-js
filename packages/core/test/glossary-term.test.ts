import { describe, expect, test } from 'vitest';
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

  test('.l and .s read the name lowercased and in its S-form', () => {
    expect(Guest.l.display).toBe('guest');
    expect(Guest.s.display).toBe('Guests');
    expect(Guest.l.s.display).toBe('guests');
    expect(Guest.l.name).toBe('Guest');
  });

  test('a call reads the term as another form', () => {
    const alice = Guest('Alice');
    expect(isTerm(alice)).toBe(true);
    expect([alice.name, alice.display]).toEqual(['Guest', 'Alice']);
  });

  test('other values are no terms', () => {
    expect(isTerm('Guest')).toBe(false);
    expect(isTerm(() => 'Guest')).toBe(false);
  });
});
