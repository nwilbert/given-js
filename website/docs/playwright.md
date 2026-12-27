---
title: Playwright
---

# Playwright

`@given-js/playwright` narrates [Playwright Test](https://playwright.dev/) suites. Steps, glossaries
and reports work as the rest of this documentation describes them for Vitest. This page covers what
differs: setting it up, loops instead of `test.for`, projects, and shards.

## Setup

It needs **Node.js 24** or later and **Playwright Test 1.65** or later.

```bash
npm install --save-dev @given-js/playwright
```

Add the reporter to the Playwright config, beside the one that prints the run:

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
});
```

Then import `test` and the steps from Given.js, and mark the tests that state behavior with
`scenario()`:

```ts
import { expect } from '@playwright/test';
import { Given, scenario, test, Then, When } from '@given-js/playwright';

test.beforeEach(async ({ page }) => {
  Given`a coffee kiosk that charges 2 €`;
  await page.goto('/kiosk');
});

test('Cancelling returns the money', scenario({ tags: ['checkout'] }), async ({ page }) => {
  When`I insert 1 € and cancel`;
  await page.getByRole('button', { name: 'Insert 1 €' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  Then`I get 1 € back`;
  await expect(page.getByRole('status')).toHaveText('Returned 1 €');
});
```

This `test` is Playwright's own with one automatic fixture added, so `test.extend`, `test.describe`,
`test.use` and the rest work as before. A suite that already extends `test` extends this one. A
scenario that passes under the `test` of `@playwright/test` fails the run, since nothing recorded
its steps.

To take Given.js out of a test, you delete its step lines and the `scenario()` argument, and import
`test` from `@playwright/test` again.

### With details of your own

`scenario()` returns Playwright's test details: a `tag` and an `annotation`. Spread them to add your
own, and keep both values of an option you set yourself:

```ts
test(
  'Cancelling returns the money',
  {
    ...scenario({ tags: ['checkout'] }),
    annotation: [
      scenario({ tags: ['checkout'] }).annotation,
      { type: 'issue', description: '…/7' },
    ],
  },
  async ({ page }) => {
    // …
  },
);
```

A test that loses the scenario's annotation to its own fails the run. Give extra tags to
`scenario({ tags })`, since a `tag` option would replace them. Call `scenario()` in each test's
own details: the report shows a scenario at the line of its `scenario()` call, so one that no test
call takes, such as one bound to a variable, fails its file.

`scenario()` on a `test.describe` makes each test in it a scenario. A test there with a `scenario()`
of its own adds its tags to the block's, and its other options stand. Only the title of a test with a
`scenario()` of its own shows its [term refs](./narration/step-text.md#scenario-titles).

## Options

The reporter takes `output`, `title`, `formats`, `glossary`, `reportUrl`, `locale` and `lint`, as the
Vitest plugin does, with the same environment variables; see
[Plugin options](./reference/plugin-options.md). Paths are relative to the Playwright config.

The reporter rewrites a Markdown glossary's [generated module](./narration/glossary.md) as a run
starts. Its module imports the term handles from `@given-js/playwright`, so a project that also
uses Vitest gives each runner a module of its own.

`@given-js/playwright` installs the same [`given` command](./reference/given-command.md) as
`@given-js/vitest`: `npx given glossary` reads the reporter's options from the Playwright config,
and `npx given report` renders the report.

## Tags

A scenario's tags are Playwright tags too, and each scenario also gets `@given`:

```bash
npx playwright test --grep @given      # only the scenarios
npx playwright test --grep @checkout   # only those tagged checkout
```

Write a tag with or without its `@`. The report shows it without.

## Steps in Playwright's own report

Each step also appears in the step tree of Playwright's HTML report, trace viewer and UI mode, at the
line that wrote it. There a step line is a marker without a duration: the actions after it stand
beside it, not inside it, and Playwright may list the first of them before the marker.

### Nested steps

To group a step's actions, wrap them in Playwright's own `test.step` and write the step line inside:

```ts
async function insert(page: Page, euros: number): Promise<void> {
  await test.step(`insert ${euros} €`, async () => {
    When`I insert ${euros} €`;
    for (let coin = 0; coin < euros; coin++) {
      await page.getByRole('button', { name: 'Insert 1 €' }).click();
    }
  });
}

await insert(page, 2);
```

Playwright then shows one entry that holds the step and its actions, with their durations:

```text
insert 2 €                  74ms
  When I insert 2 €
  Click                     37ms
  Click                     26ms
```

- **The Given.js report shows `When I insert 2 €`** as the next step of the scenario's one list. It
  doesn't show the `test.step` or nest what is in it.
- **Make the function `async` and `await` the `test.step`**, or Playwright shows the entry at the line
  that called the function.
- **Nest further** with a `test.step` inside a `test.step`. Each may hold step lines.
- **In parallel**, under `Promise.all`, each `test.step` keeps its own steps in Playwright's tree, and
  the Given.js report lists them in the order they ran. `attach` adds to the step that opened last, so
  call it before the first `await` after its step line.
- **Removing Given.js** deletes the step line. The `test.step` is Playwright's and stays.

## Setup in hooks and fixtures

A `Given` in a `beforeEach` hook or a fixture records in each test it runs for. A worker-scoped
fixture is set up once per worker, inside the first test that uses it, and the reporter gives its
steps to every scenario that uses it, as pytest-given does for a module-scoped fixture:

- **First, whichever test set it up.** Its steps come before the scenario's own, in every case, so
  the report reads the same however the tests land on workers and shards. Each project's cases
  show the steps one of its own tests recorded, so a step that names the browser names the
  project's.
- **Used directly or not.** A scenario uses the fixture when its test or a `beforeEach` or
  `afterEach` hook names it, or another fixture they use does. Playwright does not say which
  fixtures a test uses, so the reporter reads it from the source: what each function's first
  parameter destructures, and the fixtures that `test.extend({ … })` and `test.use({ … })` define.
- **What it cannot read**, such as a test function imported from another file, it warns of, and a
  worker fixture used only through it keeps its steps in the test that set it up.
- **An automatic worker fixture**, or one a `beforeAll` hook uses, is set up before any test, and
  its step records nothing.

A step in a `beforeAll` or `afterAll` hook records nothing and warns, since Playwright does not say
which tests the hook belongs to. Narrate shared setup in a `beforeEach` hook instead.

Given.js finds a step in the wrong place when the run ends: a `When` or `Then` before the test
body, or any step after it, fails the run and names the test.

## Parameter tables

Playwright has no `test.for`; a suite [loops over its
rows](https://playwright.dev/docs/test-parameterize) and declares one test for each.
`scenario({ row })` says which row a test runs, and the tests of one loop become one scenario with a
[parameter table](./narration/parameter-tables.md):

```ts
for (const { euros, served } of [
  { euros: 1, served: false },
  { euros: 2, served: true },
]) {
  test(`Paying ${euros} €`, scenario({ row: { euros, served } }), async ({ page }) => {
    await insert(page, euros);
    When`I buy a coffee`;
    await page.getByRole('button', { name: 'Buy a coffee' }).click();
    Then`the coffee ${served ? 'is served' : 'is refused'}`;
    await expect(page.getByText('Enjoy your coffee')).toBeVisible({ visible: served });
  });
}
```

The report shows one scenario, _Paying {euros} €_, with a column for `euros` and one for `served`.

- **The row's keys are the columns.** Destructure the row in the loop, so that each key is a bare
  name in the steps. Every row of a loop needs the same keys.
- **Without a `row`**, each test of the loop is a scenario of its own.
- **`named(…)`** gives a row a [case ID](./narration/parameter-tables.md#rows). Pass such a row
  whole, since the ID is on the object:

  ```ts
  for (const row of [named('a-euro-short', { euros: 1 }), { euros: 2 }]) {
    const { euros } = row;
    test(`Paying ${euros} €`, scenario({ row }), async ({ page }) => {
      // …
    });
  }
  ```

- **A loop around a `test.describe`** works too. If the describe has a title that names the row,
  each row is a scenario of its own, under its own describe. The row goes on each test's
  `scenario({ row })`: a row on the describe's `scenario()` fails the run, since a row is a test's
  own.

`cases(…)` is Vitest's alone.

### Titles

Playwright refuses two tests of one title, so a loop's title names its row. Given.js reads the
title from the test file, as it reads a step: `${euros}` becomes a placeholder, and
`${served ? 'served' : 'refused'}` on a Boolean shows both phrases. A term handle is a term
ref, the same in every row. Any other substitution in the title fails the run: give its value a row key of its own. So does a title that shows other values than
its row holds.

The title has to be a string or a template in the `test(…)` call itself. Where it is a variable, as
in a helper that declares tests, each row reports as a scenario of its own, with a warning.

## Projects

When a scenario ran in more than one Playwright project, the project is the first column of its
parameter table, and a plain scenario gets a table with a row for each. A scenario that ran in one
project, such as one of a setup project, has no such column. Each project needs a name of its own, and
a row can then have no key named `project`. One project may go without a name, which the column shows
as `(unnamed)`.

## Shards

A shard writes no report of its own. Merging the shards' blobs writes the one an unsharded run
would, with a setup project's tests, which every shard runs, in it once:

```bash
npx playwright test --shard=1/2 --reporter=blob   # on one machine
npx playwright test --shard=2/2 --reporter=blob   # on another
npx playwright merge-reports --config playwright.config.ts all-blob-reports
```

`--config` names the config with the Given.js reporter in it. The shards may have run in a checkout at
another path. Blobs of several full runs, one per
operating system say, can't be merged into one report, and the run says so. Write a report for each.

## What a report shows

- **Retries:** the last attempt. A refused step fails the run in whichever attempt it was.
- **`--repeat-each`:** the first repeat that failed, or else the first.
- **`test.fail`:** an expected failure, or a failed scenario once the test passes.
- **`test.skip` and `test.fixme`:** a skipped scenario, with the reason the test gives.
- **A test that never started,** because a serial test before it failed or `--max-failures` was
  reached, is skipped as `did not run`.
- **A failure in a hook or a fixture** alone gives the status `error`, as under
  [Vitest](./narration/scenarios.md#errors). An interrupted test, or one that
  `globalTimeout` cuts off, has it too.

The screenshots, videos and traces Playwright takes itself stay in its own report. To show a
screenshot in Given.js's, [attach it](./narration/attachments.md#images):
`#!ts attach('Kiosk', await page.screenshot())`.
