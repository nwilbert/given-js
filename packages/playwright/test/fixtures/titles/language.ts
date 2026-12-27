import { glossary } from '@given-js/playwright';

export const pg = glossary();
export const Guest = pg.actor('Guest', 'A person who books.');
export const Room = pg.workObject('Room', 'A bookable room.');
