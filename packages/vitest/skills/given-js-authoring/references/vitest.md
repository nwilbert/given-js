# Under Vitest

`@given-js/vitest` narrates Vitest suites. The rules of the other guides hold as they are, and
`parameter-tables.md` is written for Vitest's `test.for`. This guide covers what only Vitest has.

## Setup

The plugin installs Given.js's runner and reporter, and writes the report when it has an output
directory:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({ plugins: [given({ output: 'reports/given' })] });
```

Import the steps and `scenario` from `@given-js/vitest`; `test`, `describe` and the hooks stay
Vitest's own. A runner the project configures still runs, with Given.js's on top of it, and a
`--reporter` flag keeps Given.js's reporter beside the one it names.

## Hooks, fixtures and helpers

- A `Given` in a `beforeEach` hook or a `test.extend` fixture records in each test it runs for.
- A `Given` in a `beforeAll` hook is recorded once and leads every scenario of its `describe`
  block, outermost block first.
- A `When` or `Then` before the test body fails the run. A step in `afterEach`, `afterAll`,
  `onTestFinished` or a fixture's teardown throws, and one in an `aroundEach` hook records nothing
  and warns.
- **No concurrent scenarios.** Given.js records one test at a time per worker: a scenario that runs
  at once with another test, under `test.concurrent` or in a `describe.concurrent` block, fails the
  run. A `beforeAll` step of a concurrent block records nothing and warns.
- A `.helper` returns what its function returns: a promise only when its function returns one.

## Projects and shards

- **Projects.** A config with several projects records one per run: pick it with
  `vitest --project <name>`, and the report goes to `<output>/<project>/report.json`. Only a project
  that installs the plugin counts, so a plain project beside it runs along.
- **Shards.** A shard writes no report. `vitest --merge-reports <dir>` merges their blobs into the
  report an unsharded run would write; with several projects, the merge takes `--project <name>` too
  and writes that project's report. A blob holds about 400 MB of attached images: when one fails with
  `Invalid string length`, use more shards or smaller images.

## What the report shows

The last attempt of a retried test; `test.fails` as an expected failure; `test.skip` and `test.todo`
as skipped; a test that a failed `beforeAll` hook kept from running as an error.

A run filtered by test name, `vitest -t <pattern>`, marks every test it leaves out as skipped, so
select test files instead when the report should show only some.
