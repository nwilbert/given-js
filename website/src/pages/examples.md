---
title: Example reports
description: The example suites' reports, rendered by pytest-given.
---

# Example reports

The example suites live under
[`examples/`](https://github.com/nwilbert/given-js/tree/main/examples). Each is run when this site
is built, and pytest-given renders the report the run writes, so the reports show the examples as
they are on `main`, whichever version of the docs you are reading.

- [`coffeeshop/coffeeshop.test.ts`](https://github.com/nwilbert/given-js/blob/main/examples/coffeeshop/coffeeshop.test.ts)
  · [report](pathname:///given-js/examples/coffeeshop.html) — pytest-given's coffee shop
  example, ported to Vitest: every authoring form, including `Given` steps in `beforeAll` and
  `beforeEach` hooks, attachments, helpers, an expected error, and `test.for` cases merged into
  parameter tables with case IDs from `named(…)`.
- [`coffeeshop-js/coffeeshop.test.js`](https://github.com/nwilbert/given-js/blob/main/examples/coffeeshop-js/coffeeshop.test.js)
  · [report](pathname:///given-js/examples/coffeeshop-js.html) — the same suite in plain
  JavaScript, without its types.
- [`hotel-booking/hotel-booking.test.ts`](https://github.com/nwilbert/given-js/blob/main/examples/hotel-booking/hotel-booking.test.ts)
  · [report](pathname:///given-js/examples/hotel-booking.html) — pytest-given's hotel booking
  example over a glossary declared in code
  ([`language.ts`](https://github.com/nwilbert/given-js/blob/main/examples/hotel-booking/language.ts)),
  with sections and avoided words. One case fails on purpose, to show how a failure reads.
- [`table-glossary/table-glossary.test.ts`](https://github.com/nwilbert/given-js/blob/main/examples/table-glossary/table-glossary.test.ts)
  · [report](pathname:///given-js/examples/table-glossary.html) — a hotel booking whose steps
  name the terms of a Markdown
  [`GLOSSARY.md`](https://github.com/nwilbert/given-js/blob/main/examples/table-glossary/GLOSSARY.md)
  through the handles the plugin generates from it.

- [`coffee-kiosk/coffee-kiosk.spec.ts`](https://github.com/nwilbert/given-js/blob/main/examples/coffee-kiosk/coffee-kiosk.spec.ts)
  · [report](pathname:///given-js/examples/coffee-kiosk.html) — a web page under Playwright Test,
  on a desktop and a phone, which the parameter tables show as projects. One scenario fails on
  purpose.

The [self-report](pathname:///given-js/examples/self-report.html) is Given.js's own test suite,
narrated with Given.js in the vocabulary of its
[`GLOSSARY.md`](https://github.com/nwilbert/given-js/blob/main/GLOSSARY.md), as pytest-given's
self-report narrates its own. A scenario states one rule Given.js keeps, in the test that checks it.

[Reading reports](/docs/reports/reading-reports) explains what a report shows. pytest-given's own
[example reports](https://nwilbert.github.io/pytest-given/latest/examples/) show the same
examples as pytest suites.
