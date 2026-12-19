# @given-js/core

The core of [Given.js](https://nwilbert.github.io/given-js/) that its adapters share: steps, the
recorder, grouping, glossaries and the report writer. It imports no test runner, but reads the
source shapes of both: Vitest's `test.for` rows and Playwright's fixture definitions.

Install an adapter instead, which depends on this package and re-exports its authoring API:

- [`@given-js/vitest`](https://www.npmjs.com/package/@given-js/vitest) for Vitest
- [`@given-js/playwright`](https://www.npmjs.com/package/@given-js/playwright) for Playwright Test
