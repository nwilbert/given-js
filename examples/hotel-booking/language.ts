// The ubiquitous language for group bookings, declared in code: each declaration registers a term
// and returns its handle. The plugin's `glossary: { module: 'language.ts' }` puts it in the report.
import { glossary } from '@given-js/vitest';

export const pg = glossary();

// Terms are declared through sections, which the report's Glossary tab can group by. `Organizer`,
// `Guest`, `Booking System` and `Room` stay outside any section. `avoid` names words the team does
// not use for a term.
export const Organizer = pg.actor(
  'Organizer',
  'Person booking accommodation on behalf of a group.',
);
export const Guest = pg.actor('Guest', 'Individual traveler in the group.', {
  avoid: ['Customer', 'Client'],
});
export const BookingSystem = pg.actor('Booking System', 'Automated back-end for stays.');

export const Room = pg.workObject('Room', 'A bookable hotel room.');

const bookingTerms = pg.section('Booking');
export const Booking = bookingTerms.workObject(
  'Booking',
  'A claim on one or more **rooms** for given dates.',
  { avoid: ['Reservation (in partner APIs only)'] },
);
export const Confirmation = bookingTerms.workObject(
  'Confirmation',
  'Notification of a successful **booking**.',
  { avoid: ['Receipt'] },
);
export const confirm = bookingTerms.activity(
  'confirm',
  'Guarantee a paid **booking** so its **rooms** are held for arrival.',
);
export const cancel = bookingTerms.activity('cancel', 'Withdraw a **booking** before arrival.');
export const rebook = bookingTerms.activity(
  'rebook',
  'Restore a cancelled **booking** for the same **rooms** and dates.',
);

const paymentTerms = pg.section('Payment');
export const Payment = paymentTerms.workObject('Payment', 'Money transferred for a **booking**.');
// `decline` is in the ubiquitous language but no story sentence uses it yet.
export const decline = paymentTerms.activity(
  'decline',
  'Refuse a **payment**, leaving its **booking** pending.',
);
export const refund = paymentTerms.activity(
  'refund',
  'Return the **payment** for a cancelled **booking**.',
);

// Vocabulary the team has not classified or defined yet. Kind inference from the stories will
// settle their kinds once stories arrive (Phase 4).
export const redeems = pg('redeems');
export const loyaltyPoints = pg('loyalty points');
