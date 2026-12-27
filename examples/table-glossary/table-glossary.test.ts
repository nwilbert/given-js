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

test('A Guest booking an available room receives a Confirmation', scenario(), () => {
  Given`the ${terms.Room} is available`;
  const catalog = { Standard: true, Suite: false };
  When`${terms.Guest} ${terms.book.s} the ${terms.Room}`;
  const confirmation = book(catalog);
  Then`the ${terms.Guest} receives a ${terms.Confirmation}`;
  expect(confirmation?.room).toBe('Standard');
  Then`the ${terms.CancellationPolicy} applies to the ${terms.Room}`;
  expect(confirmation?.cancellationPolicy).toBeTruthy();
});

test('A Guest cannot book an unavailable room', scenario(), () => {
  Given`no ${terms.Room} is available`;
  const catalog = { Suite: false };
  When`${terms.Guest} ${terms.book.s} a ${terms.Room}`;
  const confirmation = book(catalog);
  Then`no ${terms.Confirmation} is issued`;
  expect(confirmation).toBeNull();
});
