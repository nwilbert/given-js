# Given.js

Narrated scenarios for TypeScript and JavaScript tests, reported with
[pytest-given](https://github.com/nwilbert/pytest-given).

Given.js records given/when/then steps written as lines of their own in ordinary test bodies, with
typed values and term refs in the step text, and merges parameterized tests into one scenario with
a parameter table. It writes pytest-given's report JSON, which `pytest-given report` renders as
HTML or Markdown.

```ts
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
```

`Guest`, `Booking`, `cancel` and the rest are terms of the example's glossary, which the report links
wherever a step names them; `.s` adds the -s ending.

The tests stay plain Vitest tests. To take Given.js out of one, you delete its step lines and the
`scenario()` argument by hand, unwrap `named(…)` where a row has a case ID, and write out a term that
a title names; nothing else in the test changes.

<p align="center">
  <a href="https://nwilbert.github.io/given-js/examples/hotel-booking.html#scenario=hotel-booking/cancelling-a-paid-booking-refunds-it-and-notifies-the-guest">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/nwilbert/given-js/main/website/static/img/report-screenshot-dark.png">
      <img src="https://raw.githubusercontent.com/nwilbert/given-js/main/website/static/img/report-screenshot-light.png" alt="The HTML report of the Hotel booking example: a sidebar of status filters and browse options beside a list of scenarios, one expanded to its Given, When and Then steps with glossary terms underlined." width="840">
    </picture>
  </a>
  <br>
  <em>The report of the Hotel booking example, with the test above expanded.</em>
</p>

**Status:** 0.x: the API may still change between minor releases. Under Vitest and Playwright Test, recording,
parameter tables, merged shards, term refs resolved against a Markdown glossary, with a typed
module of term handles generated from it, or against a glossary declared in code, the `given`
command and the agent skills work. Under Vitest alone, so do shared `Given` steps from `beforeAll`
hooks. The design is
[docs/specs/2026-11-22-typescript-integration-design.md](docs/specs/2026-11-22-typescript-integration-design.md),
and [Playwright's](docs/specs/2026-11-27-typescript-playwright-design.md) builds on it. Stories come
later, with [a spec of their own](docs/specs/proposed/2026-12-04-typescript-stories-design.md).

**Documentation:** [nwilbert.github.io/given-js](https://nwilbert.github.io/given-js/)

## Quick start

Given.js needs Node.js 24 or later and Vitest 5.1 or later. Rendering its reports as HTML or
Markdown also needs [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.10 or later, which runs
pytest-given and fetches a Python for it if there is none.

```bash
npm install --save-dev @given-js/vitest
```

Add the plugin to the Vitest config, with the directory the report goes in:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Coffee Shop' })],
});
```

A run then writes `reports/given/report.json`. With uv installed, render it:

```bash
npx given report reports/given/report.json -o reports/given/report.html
npx given report reports/given/report.json -o reports/given/report.md
```

For Playwright, install `@given-js/playwright` and add its reporter to the Playwright config, as
[Getting started](https://nwilbert.github.io/given-js/docs/getting-started/?runner=playwright) describes.

The [documentation](https://nwilbert.github.io/given-js/) covers writing scenarios, parameter
tables, glossaries, producing reports and the agent skills, with
[example reports](https://nwilbert.github.io/given-js/examples) and a page for readers
[coming from pytest-given](https://nwilbert.github.io/given-js/docs/reference/coming-from-pytest-given).

## Packages

| Package                | Contents                                                                        |
| ---------------------- | ------------------------------------------------------------------------------- |
| `@given-js/core`       | Steps, recorder, grouping, glossary and the report writer. No runner.           |
| `@given-js/vitest`     | The Vitest adapter: `scenario`, runner, reporter, Vite plugin, `given` command. |
| `@given-js/playwright` | The Playwright Test adapter: `scenario`, `test` and the reporter.               |

Each package has a README of its own, under `packages/`, which npm shows on its page.

## Contributing

See [AGENTS.md](AGENTS.md).
