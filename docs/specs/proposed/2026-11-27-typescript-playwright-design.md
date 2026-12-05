# TypeScript Integration: Playwright Test — Design Spec

## Goal

Bring Given.js to Playwright Test, so browser tests narrate their scenarios and attach screenshots.
This adds `@given-js/playwright` beside `@given-js/vitest`, on the Core the
[TypeScript integration](../2026-11-22-typescript-integration-design.md) builds: steps, tagged
templates, source reading, grouping, the glossary, slugs and the report writer stay as that spec
describes them. This spec says only what Playwright changes.

It lands after two others: the TypeScript integration, and the
[image attachments spec](2026-11-27-image-attachments-design.md), since a screenshot is the
attachment a browser test most wants and the report holds images only from then on.

## Non-goals

- Playwright's videos and traces in the report. The report holds images only, by the image
  attachments spec's [non-goal](2026-11-27-image-attachments-design.md#non-goals).
- Playwright's component testing.

## Architecture

```
 @given-js/core        unchanged
 @given-js/playwright  scenario, test (with an automatic fixture), reporter
```

`@given-js/playwright` depends on Core, has `@playwright/test` as a peer dependency, and
re-exports Core's authoring API. A suite imports `scenario`, `test` and the steps from it.

## Authoring

**Scenarios.** `scenario(…)` is an option of Playwright's `test`, as it is of Vitest's: it returns
Playwright's test details, with the scenario's metadata in an annotation of a reserved type, so a
scenario is `test('…', scenario({ … }), async ({ page }) => …)`. The body, its fixtures,
`testInfo`, `test.fail` and `test.skip(condition, reason)` are Playwright's own. Removing Given.js
deletes the argument and points the `test` import back at `@playwright/test`. Playwright has no
`test.for`, so how a parameterized scenario names its rows is an
[open question](#open-questions).

**Tags.** `scenario(…)` puts its tags in the details' `tag`, with the leading `@` Playwright
requires, plus `@given`, and the report shows each tag without the `@`. `--grep @given` selects the
scenarios, as `-m pytest_given` does under pytest.

**Steps** are the TypeScript integration's step lines, synchronous as under Vitest. Playwright's
`test.step` takes a callback, so a step line cannot wrap its code in one. Each step line opens an
empty `test.step` at its own line instead, unawaited, so Playwright's step tree, which its HTML
report shows, marks where each step began, nested in the helper step whose call opened it.
[Spike 2](#spikes) found it ordered and warning-free.

A `.helper` step runs inside `test.step(text, fn, { location })`, with the helper's call site as
the location, read from the stack text as source reading reads it. Without it every step would
point at Given.js's wrapper. Playwright's step tree then follows the recorder's: helpers in
helpers, a helper inside a step line, a helper of another phase as a sibling, and helpers under
`Promise.all`, since the recorder's helper frames follow the async call tree as Playwright's
steps do (see the TypeScript integration's [Recorders](../2026-11-22-typescript-integration-design.md#recorders)).
Such a helper returns a promise, even for a synchronous `fn`, since Playwright's steps are
asynchronous. `box` stays off, so a helper's error points at the line that threw, as under Vitest.

**Screenshots.** `attach` takes a `Uint8Array` or a `Buffer` as an image, by the rules of the
[image attachments spec](2026-11-27-image-attachments-design.md#writing):
`attach('Cart', await page.screenshot())`. The files go beside the report, by the
[image attachments spec](2026-11-27-image-attachments-design.md#the-schema), in any layout, since a
reader only follows `path`. The same `attach` then takes images under Vitest too.

**A project is a parameter.** Playwright runs each test once per configured project (`chromium`,
`firefox`, `webkit`), as pytest-playwright parametrizes a test by browser. With more than one
project, each case carries a `project` parameter, so a plain scenario becomes a grouped one whose
table has one row per project. A row key named `project` then fails the run.

**Setup.** Test-scoped fixtures of Playwright's `test.extend` run while the test is current, so
their `Given` steps record directly. A worker-scoped fixture is set up inside the first test that
uses it, after the automatic fixture, so its step lands in that test, as a Vitest file fixture's
does. A `beforeAll` hook runs before the test's fixtures, while `test.info()` already names the
first test of the hook's block, and nothing public names the block itself. Its step records
nothing and warns once, as does an `afterAll` step, so shared setup goes unnarrated under
Playwright (see [Open questions](#open-questions)).

## Runtime capture

**The current test.** `@given-js/playwright` exports `test`, Playwright's `test` extended with an
automatic fixture that takes `testInfo` and sets the current test. The reporter does not match
cases by ID: it reads each case from the result it arrives with (see [Shards](#shards)).

**From worker to reporter.** The automatic fixture attaches the recorded case to the test result
as a JSON attachment under a reserved name starting with `_`. It reaches the reporter with the
result. Playwright's HTML report, and its terminal output for a failure, leave out attachments
whose name starts with `_`, and the HTML report annotations whose type does, which is where the
scenario's metadata goes. Each attempt carries its own attachment, so the reporter reads the last
attempt's.

**Shards.** `npx playwright merge-reports` replays every shard's blob report into the configured
reporters, attachments included, so the reporter builds one report from a sharded run as it does
for Vitest. [Spike 3](#spikes) found a merged run identical to an unsharded one.

Merging blobs of separate full runs, one per operating system say, is not sharding: the reporter
receives every test twice, and `merge-reports` appends a suffix to the second copy's test ID, so
an ID written in the worker no longer matches. Hence the reporter takes each case from the result
its attachment arrived with. Two cases with the same node ID fail the run with a message naming
both blobs' tests, and a report per environment is the way to keep both.

**Outcomes.** Playwright's add these rows to the TypeScript integration's table:

| Playwright outcome | Status |
|---|---|
| `timedOut` | `failed`, or `error` by the same hook and fixture rules |
| `fixme` | `skipped`, with Playwright's note as `reason` |
| `interrupted` | `error` |

Playwright reports a `test.fail()` that failed with `expectedStatus` `failed`, so `xfailed` is never
guessed. It reports hooks as steps of the category `hook`, which tells `error` from `failed`.

**Tracebacks.** Playwright hands over the stack as text, which the recorder parses line by line
(`at fn (file:line:column)`), as a recorder may parse its own runner's output.

**Identities.** Playwright joins a full name with ` › `, so `id` and `case_identity.node_id` do
too, and a case's node ID puts its project first.

## The report

`metadata.tools` names `@playwright/test` and its version as the runner, and
`@given-js/playwright` as the recorder.

## Running it

```ts
// playwright.config.ts
reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
```

The options are the Vitest plugin's: `output`, `formats` and the glossary.

**Shared options move to Core.** Today `GivenOptions` lives in the Vitest adapter's reporter. Once a
second adapter takes the same options, their type moves to Core, as AGENTS.md's settings rule asks
of whatever means the same in every adapter: `output`, `formats`, `title`, `reportUrl` and the
glossary option with its code-glossary variant, which `checkGlossary` and `resolvedGlossary`
follow. Each adapter's options extend it with what is its own, such as Vitest's `locale`. The
fallbacks to `GIVEN_OUTPUT`, `GIVEN_FORMATS` and `GIVEN_REPORT_COMMAND` are Core's already
(`requestedOutput`, `requestedFormats`, `renderCommand`), so this reporter reads them as the Vitest
one does.

## Testing

A small Playwright suite against a static page writes a golden report beside the Vitest ones, with
a screenshot, two projects and a retried test, and runs sharded and not.

## Phases

1. **Spikes** (below).
2. **The adapter.** Scenarios, the fixture, the reporter, `test.step`, tags. First, the shared
   options move to Core (above).
3. **Images and projects.** Screenshots, projects as a parameter.
4. **Shards.**

## Spikes

1. **Source reading under Playwright's transform.** *Answered by the integration design's spike 1.*
   `module.findSourceMap` maps nothing under Playwright Test 1.65, and the stack text that
   Playwright's own `Error.prepareStackTrace` writes maps every call site, as Core reads it under
   Vitest.
2. **`.helper` under `test.step`.** *Done.* Playwright's step tree follows the recorder's for
   nested and recursive helpers, other phases, hooks, failures, soft failures, retries and
   `test.fail`. Under `Promise.all` it does only when the recorder's helper frames follow the
   async call tree (`AsyncLocalStorage`), not a stack. The `location` option puts each step on its
   call site. Babel keeps a helper's parameter names but not its text, so the recorder parses it.
   An empty `test.step` per step line shows in order. A worker fixture's step lands in the first
   test that uses it, and no case is current in `beforeAll`.
3. **Merged shards.** *Done.* `merge-reports` hands the reporter the same test IDs, attachments,
   step trees, statuses and retries as an unsharded run. Merging separate full runs salts the
   second copy's test IDs.

## Open questions

- **Shared setup.** A `beforeAll` step needs the hook's block, which no public API names.
  Source reading could find the `test.describe` call around the step's call site when the step
  is written in the hook itself, but not in a helper the hook calls.
- **Parameterized scenarios.** A Playwright suite loops over its rows and declares one test per
  row. `scenario({ row })` in the loop could name each case's row, and removing Given.js deletes it
  with the argument.

## Left to the builder

- The reserved attachment's name and the scenario annotation's type, both starting with `_`.
