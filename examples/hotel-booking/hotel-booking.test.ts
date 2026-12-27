// pytest-given's hotel booking example, ported to Vitest: an Organizer (Carol) reserves rooms for
// her colleagues Alice and Bob. The glossary is declared in code (language.ts), with sections and
// avoided words. Its two stories, and the pins that bind scenarios to their sentences, wait for
// the stories spec (docs/specs/proposed/2026-12-04-typescript-stories-design.md).
//
// `A declined payment leaves the booking pending` fails its gift card case on purpose: gift cards
// are not wired into the payment processor yet.
import { test as base, expect } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import {
  Booking,
  BookingSystem,
  cancel,
  Confirmation,
  confirm,
  decline,
  Guest,
  Organizer,
  Payment,
  rebook,
  refund,
  Room,
} from './language.ts';

interface Person {
  name: string;
  role?: string;
  email?: string;
  selection?: string | undefined;
}

// Each person a scenario names is a fixture that narrates who they are.
const test = base.extend<{ carol: Person; alice: Person; bob: Person }>({
  // eslint-disable-next-line no-empty-pattern -- Vitest reads a fixture's dependencies from its first parameter
  carol: async ({}, use) => {
    Given`our organizer ${Organizer('Carol')}`;
    await use({ name: 'Carol', role: 'organizer' });
  },
  // eslint-disable-next-line no-empty-pattern -- as above
  alice: async ({}, use) => {
    Given`our guest ${Guest('Alice')}`;
    await use({ name: 'Alice', email: 'alice@example.com' });
  },
  // eslint-disable-next-line no-empty-pattern -- as above
  bob: async ({}, use) => {
    Given`our guest ${Guest('Bob')}`;
    await use({ name: 'Bob', email: 'bob@example.com' });
  },
});

interface BookingState {
  organizer: string;
  room?: string;
  guests: string[];
  paid: boolean;
  confirmed: boolean;
  notified: string[];
}

const SUPPORTED_PAYMENT_METHODS = new Set(['credit card', 'debit card', 'bank transfer']);

/**
 * Confirms the booking and notifies its guests, unless the payment is declined.
 * `declineReason` stands in for the payment processor's answer.
 */
function submitPayment(
  booking: BookingState,
  method: string,
  declineReason?: string,
): string | null {
  if (!SUPPORTED_PAYMENT_METHODS.has(method)) return 'unsupported payment method';
  if (declineReason) return declineReason;
  booking.paid = booking.confirmed = true;
  booking.notified = [...booking.guests];
  return null;
}

test('A search offers only the available rooms', scenario(), ({ carol }) => {
  Given`the ${Room('Deluxe Suite')} is listed as available`;
  const catalog = { 'Deluxe Suite': { available: true }, Standard: { available: false } };
  When`${Organizer('Carol')} searches for a ${Room}`;
  const offered = Object.entries(catalog)
    .filter(([, room]) => room.available)
    .map(([name]) => name);
  Then`only the ${Room('Deluxe Suite')} is offered`;
  expect(offered).toEqual(['Deluxe Suite']);
  When`${Organizer('Carol')} selects the ${Room('Deluxe Suite')}`;
  carol.selection = offered[0];
  Then`the ${Room('Deluxe Suite')} is selected for the group`;
  expect(carol.selection).toBe('Deluxe Suite');
});

test('A paid booking is confirmed to every guest', scenario(), ({ carol, alice, bob }) => {
  Given`${Organizer('Carol')} has selected the ${Room('Deluxe Suite')}`;
  const booking: BookingState = {
    organizer: carol.name,
    room: 'Deluxe Suite',
    guests: [],
    paid: false,
    confirmed: false,
    notified: [],
  };
  When`${Organizer('Carol')} adds ${Guest('Alice')} and ${Guest('Bob')} to the ${Booking}`;
  booking.guests = [alice.name, bob.name];
  When`${Organizer('Carol')} submits the ${Payment} for the ${Booking}`;
  submitPayment(booking, 'credit card');
  Then`the ${BookingSystem} ${confirm.s} the ${Booking}`;
  expect(booking.confirmed).toBe(true);
  Then`the ${BookingSystem} sends the ${Confirmation} to ${Guest('Alice')} and ${Guest('Bob')}`;
  expect(new Set(booking.notified)).toEqual(new Set(['Alice', 'Bob']));
  When`${Guest('Alice')} and ${Guest('Bob')} check in to the ${Room('Deluxe Suite')}`;
  const checkedIn = [alice.name, bob.name].filter(
    (name) => booking.confirmed && booking.guests.includes(name),
  );
  Then`both guests are checked in`;
  expect(checkedIn).toEqual(['Alice', 'Bob']);
});

const declinedPayments = [
  { paymentMethod: 'credit card', declineReason: 'insufficient funds' },
  { paymentMethod: 'debit card', declineReason: 'expired card' },
  { paymentMethod: 'bank transfer', declineReason: 'fraud check failed' },
  // Gift cards aren't wired into the payment processor yet: this case fails until they are.
  { paymentMethod: 'gift card', declineReason: 'partial balance' },
];
test.for(declinedPayments)(
  'A declined payment leaves the booking pending',
  scenario({ rows: declinedPayments, tags: ['error-handling', 'ticket/HB-17'] }),
  ({ paymentMethod, declineReason }, { carol, alice, bob }) => {
    Given`${Organizer('Carol')} has added ${Guest('Alice')} and ${Guest('Bob')} to the ${Booking}`;
    const booking: BookingState = {
      organizer: carol.name,
      guests: [alice.name, bob.name],
      paid: false,
      confirmed: false,
      notified: [],
    };
    When`${Organizer('Carol')} submits the ${Payment} by ${paymentMethod} for the ${Booking}`;
    const response = submitPayment(booking, paymentMethod, declineReason);
    Then`the ${BookingSystem} ${decline.s} the ${Payment} because of ${declineReason}`;
    expect(response).toBe(declineReason);
    expect(booking.paid).toBe(false);
    Then`the ${Booking} stays pending and no ${Confirmation} is sent to ${Guest('Alice')} or ${Guest('Bob')}`;
    expect(booking.confirmed).toBe(false);
    expect(booking.notified).toEqual([]);
  },
);

interface Stay {
  guest: string;
  room?: string;
  status: string;
  paid?: boolean;
  refunded?: boolean;
  notified?: string[];
}

function cancelBeforeArrival(stay: Stay): void {
  if (stay.status === 'checked in') throw new Error('cannot cancel a booking after arrival');
  stay.status = 'cancelled';
  if (stay.paid) {
    stay.refunded = true;
    stay.notified = [stay.guest];
  }
}

test('Cancelling a paid booking refunds it and notifies the guest', scenario(), () => {
  Given`a ${Guest} has a confirmed ${Booking} they paid for`;
  const stay: Stay = { guest: 'Alice', status: 'confirmed', paid: true };
  When`the ${Guest} ${cancel.s} the ${Booking}`;
  cancelBeforeArrival(stay);
  Then`the ${BookingSystem} ${refund.s} the ${Payment} for the ${Booking}`;
  expect(stay.refunded).toBe(true);
  Then`the ${BookingSystem} sends a ${Confirmation} to the ${Guest}`;
  expect(stay.notified).toEqual(['Alice']);
});

function rebookCancelledBooking(stay: Stay): void {
  throw new Error(`rebooking ${stay.guest}'s cancelled booking is not supported yet`);
}

// Rebooking is a planned feature: the scenario is expected to fail until it lands.
test.fails('Rebooking restores a cancelled booking', scenario(), ({ alice }) => {
  Given`${Guest('Alice')} has cancelled her stay`;
  const stay: Stay = { guest: alice.name, status: 'cancelled' };
  When`${Guest('Alice')} ${rebook.s} the ${Booking}`;
  rebookCancelledBooking(stay);
  Then`the ${Booking} is confirmed again`;
  expect(stay.status).toBe('confirmed');
});

function checkIn(stay: Stay): void {
  if (stay.status !== 'confirmed') throw new Error(`cannot check in to a ${stay.status} booking`);
  stay.status = 'checked in';
}

test(
  'A booking can be cancelled only before its guest checks in',
  scenario({ tags: ['error-handling'] }),
  ({ alice }) => {
    Given`${Guest('Alice')} has a confirmed ${Booking} now and one next month`;
    const currentStay: Stay = { guest: alice.name, room: 'Deluxe Suite', status: 'confirmed' };
    const laterStay: Stay = { guest: alice.name, room: 'Deluxe Suite', status: 'confirmed' };
    When`${Guest('Alice')} checks in to the ${Room('Deluxe Suite')}`;
    checkIn(currentStay);
    Then`her current stay is checked in`;
    expect(currentStay.status).toBe('checked in');
    When`${Guest('Alice')} ${cancel.s} her later ${Booking}`;
    cancelBeforeArrival(laterStay);
    Then`the later booking is cancelled`;
    expect(laterStay.status).toBe('cancelled');
    When`she tries to cancel the stay she has checked in to`;
    Then`the cancellation is refused`;
    expect(() => {
      cancelBeforeArrival(currentStay);
    }).toThrow('after arrival');
  },
);
