# @given-js/vitest

Narrated scenarios for [Vitest](https://vitest.dev/) tests, reported with
[pytest-given](https://github.com/nwilbert/pytest-given).

Given.js records given/when/then steps written as lines of their own in ordinary test bodies, and
writes pytest-given's report JSON, which `npx given report` renders as HTML or Markdown.

```ts
import { expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';

test('Cancelling a paid booking refunds it', scenario(), () => {
  Given`a guest has a confirmed booking they paid for`;
  const stay: Stay = { guest: 'Alice', status: 'confirmed', paid: true };
  When`the guest cancels the booking`;
  cancelBeforeArrival(stay);
  Then`the booking system refunds the payment`;
  expect(stay.refunded).toBe(true);
});
```

It needs Node.js 24 or later and Vitest 5.1 or later.

```bash
npm install --save-dev @given-js/vitest
```

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Hotel Booking' })],
});
```

**Documentation:** [Getting started](https://nwilbert.github.io/given-js/docs/getting-started) and
the rest of [nwilbert.github.io/given-js](https://nwilbert.github.io/given-js/).
For Playwright Test, see [`@given-js/playwright`](https://www.npmjs.com/package/@given-js/playwright).
