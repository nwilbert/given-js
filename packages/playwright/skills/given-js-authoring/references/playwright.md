# Under Playwright Test

`@given-js/playwright` narrates Playwright Test suites. Steps, term refs, tags, `attach`, `fmt` and
the rules of the other guides hold as they are. This guide covers what only Playwright has.

## Setup

The reporter writes the report; it takes the options `api.md` lists, with paths relative to the
Playwright config:

```ts
// playwright.config.ts
reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
```

A `--reporter` flag replaces the configured reporters, Given.js's among them, so a run that
passes one writes no report: leave it out, or use the config's `reporter` instead.

Import `test` and the steps from `@given-js/playwright`. Its `test` is Playwright's own with one
automatic fixture added, so `test.extend`, `test.describe` and `test.use` work as before, and a
suite that already extends `test` extends this one. A scenario under the `test` of
`@playwright/test` fails the run, since nothing recorded its steps. Removing Given.js deletes the
step lines and the `scenario()` argument, and imports `test` from `@playwright/test` again.

## Marking scenarios

`scenario()` returns Playwright's test details, a `tag` and an `annotation`. To add details of your
own, spread it and keep both values of an option you set yourself:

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

A test that loses the scenario's annotation fails the run. Give extra tags to `scenario({ tags })`,
since a `tag` option would replace them. Call `scenario()` in each test's own details: one that no
test call takes, such as one bound to a variable, fails its file, since the report would show every
test it marks at its line. `scenario()` on a `test.describe` marks each test in it; a
test there with a `scenario()` of its own adds its tags to the block's.

A scenario's tags are Playwright tags too, and every scenario also gets `@given`:
`npx playwright test --grep @checkout` runs one tag.

## Parameter tables: loops

Playwright has no `test.for`, so `scenario()` takes a `row` there and no `rows`. A loop declares one test per
row, and `scenario({ row })` names the row a test runs; the tests of one loop become one scenario
with a parameter table:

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

- **The row's keys are the columns.** Destructure the row in the loop, so each key is a bare name in
  the steps, and give every row of the loop the same keys. Every rule of `parameter-tables.md`
  applies, `test.for` read as the loop.
- **Without `row`**, each test of the loop is a scenario of its own.
- **`named(…)`** gives a row a case ID. Pass such a row whole, since the ID is on the object: `for
(const row of [named('a-euro-short', { euros: 1 }), { euros: 2 }])`, then `scenario({ row })`.
- **The title names its row**, since Playwright refuses two tests of one title. Write it as a string
  or template in the `test(…)` call itself: `${euros}` becomes a placeholder, and
  `${served ? 'served' : 'refused'}` on a Boolean row key shows both phrases. A term
  handle, `${terms.guest}`, is a term ref, the same in every row. Any other substitution in the title fails the run, and so
  does a title that shows other values than its row; give the value a row key of its own. A title in
  a variable, as in a helper that declares tests, makes each row a scenario of its own, with a
  warning.
- **A loop around a `test.describe`** works too. If the describe's title names the row, each row is
  a scenario of its own. The row goes on each test's `scenario({ row })`: one on the describe's
  fails the run.

## Hooks and fixtures

- A `Given` in a `beforeEach` hook or a fixture records in each test it runs for.
- A worker-scoped fixture is set up once per worker, inside the first test that uses it. The
  reporter puts its steps first in every scenario that uses it, through a hook or another fixture
  too, which it reads from the source. Declare a test's function in the test call or in the same
  file, and fixtures in the `test.extend({ … })` call: the reporter warns of what it cannot read.
- An automatic worker fixture, or one a `beforeAll` hook uses, is set up before any test, and its
  step records nothing.
- A step in a `beforeAll` or `afterAll` hook records nothing and warns, since Playwright does not
  say which tests the hook belongs to. Narrate shared setup in a `beforeEach` hook.
- A `When` or `Then` before the test body, or any step after it, fails the run.

## Nested steps

Each step also shows in Playwright's own HTML report, trace viewer and UI mode, at its line. There a
step line is a marker without a duration, and the actions after it stand beside it. To group a step's
actions under one entry with its duration, wrap them in Playwright's own `test.step` and write the step
line inside:

```ts
async function insert(page: Page, euros: number): Promise<void> {
  await test.step(`insert ${euros} €`, async () => {
    When`I insert ${euros} €`;
    for (let coin = 0; coin < euros; coin++) {
      await page.getByRole('button', { name: 'Insert 1 €' }).click();
    }
  });
}
```

- Use it where the grouping helps someone who reads the trace, such as a page action of several clicks.
  Most steps need none.
- Make the function `async` and `await` the `test.step`, or Playwright shows the entry at the caller's
  line.
- A `test.step` inside a `test.step` nests further. Each may hold step lines.
- The Given.js report shows neither the `test.step` nor its nesting: `When I insert 2 €` is the next step
  of the scenario's one list. So a `test.step` without a step line narrates nothing there.
- Under `Promise.all`, the Given.js report lists the steps in the order they ran, and `attach` adds to
  the step that opened last: call it before the first `await` after its step line.
- Removing Given.js deletes the step line and leaves the `test.step`.

## Projects and shards

- **Projects.** One run writes one report. A scenario that ran in more than one project takes the
  project as the first column of its parameter table, so a row can have no key named `project`. A
  scenario that ran in one project, such as a setup project's, has no such column.
- **Shards.** A shard writes no report. `npx playwright merge-reports --config <config> <blobs>`
  writes the one an unsharded run would; `--config` names the config with the Given.js reporter.

## What the report shows

The last attempt of a retried test; the first failed repeat of `--repeat-each`, or else the first;
`test.fail` as an expected failure; `test.skip` and `test.fixme` as skipped, with their reason; a
test that never started as skipped, `did not run`. The screenshots, videos and traces
Playwright takes itself stay in its own report. To show one here, attach it:
`attach('Page', await page.screenshot())`. Without the `await`, it throws.
