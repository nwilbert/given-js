// The handles for GLOSSARY.md's terms, written by hand. Each names a row of the glossary's table;
// a step that uses one whose row is gone fails the run.
import { term } from '@given-js/vitest';

export const Pg = {
  Guest: term('Guest'),
  Room: term('Room'),
  book: term('book'),
  Confirmation: term('Confirmation'),
  'Cancellation Policy': term('Cancellation Policy'),
  Overbooking: term('Overbooking'),
};
