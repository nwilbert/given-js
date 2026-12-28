---
title: Playwright
---

# Playwright

`@given-js/playwright` is the Given.js package for [Playwright Test](https://playwright.dev/). It
provides a `test` function and a reporter. This page explains how they work with Playwright's tags,
`test.step`, hooks and fixtures, and how the report shows retries, skipped tests and failures.

To install it, see [Getting started](./getting-started.mdx?runner=playwright). Writing scenarios is
covered under [Narration](./narration/scenarios.mdx), looping over rows under
[Parameter tables](./narration/parameter-tables.mdx?runner=playwright), and running several projects
or shards under [Projects & shards](./reports/projects-and-shards.mdx?runner=playwright).

## The `test` function

The `test` of `@given-js/playwright` is Playwright's own with one automatic fixture added, so
`test.extend`, `test.describe`, `test.use` and the rest work as before. A suite that already extends
`test` extends this one. A scenario that passes under the `test` of `@playwright/test` fails the run,
since nothing recorded its steps.

To take Given.js out of a test, you delete its step lines and the `scenario()` argument, and import
`test` from `@playwright/test` again.

### On a `test.describe`

`scenario()` on a `test.describe` makes each test in it a scenario. A test there with a `scenario()`
of its own adds its tags to the block's, and its other options stand. Only the title of a test with a
`scenario()` of its own shows its [term refs](./narration/step-text.md#scenario-titles).

## Options

The reporter takes the same [options](./reference/plugin-options.mdx?runner=playwright) as the Vitest
plugin, with the same environment variables. Paths are relative to the Playwright config.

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

Each step also appears in the step tree of Playwright's HTML report, trace viewer and UI mode, at
the line that wrote it. There a step line is a marker without a duration: the actions after it are
listed next to it, not inside it, and Playwright may list the first of them before the marker.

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

## Hooks and fixtures

A `Given` in a `beforeEach` hook or a fixture is recorded in each test it runs for. A worker-scoped
fixture is set up once per worker, inside the first test that uses it, and the reporter gives its
steps to every scenario that uses it, as pytest-given does for a module-scoped fixture:

- **First, whichever test set it up.** Its steps come before the scenario's own, in every case, so
  the report is the same however the tests are distributed over workers and shards. Each project's cases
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

## What a report shows

- **Retries:** the last attempt. A refused step fails the run in whichever attempt it was.
- **`--repeat-each`:** the first repeat that failed, or else the first.
- **`test.fail`:** an expected failure, or a failed scenario once the test passes.
- **`test.skip` and `test.fixme`:** a skipped scenario, with the reason the test gives.
- **A test that never started,** because a serial test before it failed or `--max-failures` was
  reached, is skipped as `did not run`.
- **A failure in a hook or a fixture** alone gives the status `error`. An interrupted test, or one that
  `globalTimeout` cuts off, has it too.

The screenshots, videos and traces Playwright takes itself stay in its own report. To show a
screenshot in Given.js's, [attach it](./narration/attachments.md#images):
`#!ts attach('Kiosk', await page.screenshot())`.
