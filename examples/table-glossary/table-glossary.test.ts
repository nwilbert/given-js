// pytest-given's table glossary example, ported to Vitest: a hotel booking whose steps name the
// terms of GLOSSARY.md through the handles the plugin generates. Stories and kinds come later.
//
// 'Overbooking' is in the glossary but no step names it; the report's glossary holds it anyway.
import { expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { terms } from './terms.generated.ts';

interface Booking {
  room: string;
  cancellationPolicy: string;
}

/** Books the first available room, or returns null when every room is taken. */
function book(catalog: Record<string, boolean>): Booking | null {
  const room = Object.entries(catalog).find(([, available]) => available)?.[0];
  if (room === undefined) return null;
  return { room, cancellationPolicy: 'free until 24 hours before arrival' };
}

test('A guest booking an available room receives a confirmation', scenario(), () => {
  Given`the ${terms.room} is available`;
  const catalog = { Standard: true, Suite: false };
  When`the ${terms.guest} ${terms.book.s} the ${terms.room}`;
  const confirmation = book(catalog);
  Then`the ${terms.guest} receives a ${terms.confirmation}`;
  expect(confirmation?.room).toBe('Standard');
  Then`the ${terms.cancellationPolicy} applies to the ${terms.room}`;
  expect(confirmation?.cancellationPolicy).toBeTruthy();
});

test('A guest cannot book an unavailable room', scenario(), () => {
  Given`no ${terms.room} is available`;
  const catalog = { Suite: false };
  When`the ${terms.guest} ${terms.book.s} a ${terms.room}`;
  const confirmation = book(catalog);
  Then`no ${terms.confirmation} is issued`;
  expect(confirmation).toBeNull();
});
