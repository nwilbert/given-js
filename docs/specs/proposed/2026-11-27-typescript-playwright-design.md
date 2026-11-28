# TypeScript Integration: Playwright Test — Design Spec

## Goal

Bring Given.js to Playwright Test, so browser tests narrate their scenarios and attach screenshots.
This adds `@given-js/playwright` beside `@given-js/vitest`, on the Core the
[TypeScript integration](2026-11-22-typescript-integration-design.md) builds: steps, tagged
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
`test.step` takes a callback, so a step line cannot wrap its code in one, and Playwright's trace
viewer and HTML report do not show the step lines' text (see [Open questions](#open-questions)). A
`.helper` step does run inside `test.step(text, fn)`, so helpers show there. Such a helper returns
a promise, since Playwright's steps are asynchronous.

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
their `Given` steps record directly. A worker-scoped fixture runs outside any test, so its step
records nothing and warns once, as the TypeScript integration's shared setup does where the runner
cannot say which block a hook belongs to.

## Runtime capture

**The current test.** `@given-js/playwright` exports `test`, Playwright's `test` extended with an
automatic fixture that takes `testInfo` and sets the current test, a `TestIdentity` keyed by
`testInfo.testId`. The reporter receives the same test ID.

**From worker to reporter.** The automatic fixture attaches the recorded case to the test result
as a JSON attachment under a reserved name. It reaches the reporter with the result, and the
reporter leaves it out of Playwright's own HTML report. Each retry's attachment replaces the one
before, so what is left is the last attempt.

**Shards.** `npx playwright merge-reports` replays every shard's blob report into the configured
reporters, attachments included, so the reporter builds one report from a sharded run as it does
for Vitest.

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

## Testing

A small Playwright suite against a static page writes a golden report beside the Vitest ones, with
a screenshot, two projects and a retried test, and runs sharded and not.

## Phases

1. **Spikes** (below).
2. **The adapter.** Scenarios, the fixture, the reporter, `test.step`, tags.
3. **Images and projects.** Screenshots, projects as a parameter.
4. **Shards.**

## Spikes

1. **Source reading under Playwright's transform.** *Answered by the integration design's spike 1.*
   `module.findSourceMap` maps nothing under Playwright Test 1.65, and the stack text that
   Playwright's own `Error.prepareStackTrace` writes maps every call site, as Core reads it under
   Vitest.
2. **`.helper` under `test.step`.** Does Playwright's step tree follow ours when a helper's step
   nests inside another?
3. **Merged shards.** Does `npx playwright merge-reports` hand the reporter each case's reserved
   attachment and test ID, as an unsharded run does?

## Open questions

- **Step lines in Playwright's own views.** An empty `test.step` per step line, or an entry in
  `testInfo.annotations`, could mark in the trace viewer and HTML report where each step began.
- **Parameterized scenarios.** A Playwright suite loops over its rows and declares one test per
  row. `scenario({ row })` in the loop could name each case's row, and removing Given.js deletes it
  with the argument.

## Left to the builder

- The reserved attachment's name.
