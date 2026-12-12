# TypeScript Integration: Playwright Test — Design Spec

## Goal

Bring Given.js to Playwright Test, so browser tests narrate their scenarios. This adds
`@given-js/playwright` beside `@given-js/vitest`, on the Core the
[TypeScript integration](2026-11-22-typescript-integration-design.md) builds: steps, tagged
templates, source reading, grouping, the glossary, slugs and the report writer stay as that spec
describes them. This spec says only what Playwright changes.

It needs nothing new from pytest-given: its reports are report schema v1.

## Non-goals

- Screenshots in the report. They wait for
  [image attachments](proposed/2026-12-10-typescript-image-attachments-design.md), which come to every
  adapter at once. Playwright's own HTML report keeps showing the screenshots a test takes.
- Playwright's videos and traces in the report.
- Playwright's component testing.

## Architecture

```
 @given-js/core        plus the shared options, a title's substitutions, a row per test
 @given-js/playwright  scenario, test (with an automatic fixture), reporter
```

`@given-js/playwright` depends on Core, has `@playwright/test` as a peer dependency, and
re-exports Core's authoring API. A suite imports `scenario`, `test` and the steps from it.

## Authoring

**Scenarios.** `scenario(…)` is an option of Playwright's `test`, as it is of Vitest's: it returns
Playwright's test details, with the scenario's metadata in an annotation of a reserved type, so a
scenario is `test('…', scenario({ … }), async ({ page }) => …)`. The body, its fixtures,
`testInfo`, `test.fail` and `test.skip(condition, reason)` are Playwright's own. Removing Given.js
deletes the argument and points the `test` import back at `@playwright/test`. Options are `tags`,
`groupCases` and `row` (see [Parameterized scenarios](#parameterized-scenarios)).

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
`Promise.all`, since the recorder's helper frames follow the async call tree as Playwright's steps
do (see the TypeScript integration's
[Recorders](2026-11-22-typescript-integration-design.md#recorders)). Such a helper returns a
promise, even for a synchronous `fn`, since Playwright's steps are asynchronous. `box` stays off,
so a helper's error points at the line that threw, as under Vitest.

**Setup.** Test-scoped fixtures of Playwright's `test.extend` run while the test is current, so
their `Given` steps record directly. A worker-scoped fixture is set up inside the first test that
uses it, after the automatic fixture, so its step is recorded in that test alone. The reporter
gives it to every scenario that uses the fixture (see
[Worker-scoped fixtures](#worker-scoped-fixtures)). An automatic worker fixture, or one a
`beforeAll` hook uses, is set up before any test is current, and its step records nothing. A
`beforeAll` hook runs before the test's fixtures, while `test.info()` already names the first
test of the hook's block, and nothing public names the block itself. Its step records
nothing and warns once, as does an `afterAll` step, so shared setup goes unnarrated under
Playwright (see [Open questions](#open-questions)).

## Parameterized scenarios

Playwright has no `test.for`. A suite loops over its rows and declares one test per row, and
Playwright refuses two tests of one title, so the title names the row. `scenario({ row })` says
which row a test is:

```ts
for (const { euros, served } of [
  { euros: 1, served: false },
  { euros: 2, served: true },
]) {
  test(`Paying ${euros} euros`, scenario({ row: { euros, served } }), async ({ page }) => {
    When`I insert ${euros} euros`;
    await page.getByRole('button', { name: `${euros} €` }).click();
    Then`the coffee ${served ? 'is served' : 'is refused'}`;
    await expect(page.getByText('Enjoy!')).toBeVisible({ visible: served });
  });
}
```

This reports as one scenario, `Paying {euros} euros`, with a parameter table of two rows. Removing
Given.js deletes the argument, and the loop, its rows and the title are the suite's own.
`rows.forEach(…)`, which Playwright's documentation uses, works the same.

- **The row** is an object whose keys are the columns, as a `cases(…)` row is under Vitest. The
  substitutions name its keys, so the loop destructures it. A loop variable the row leaves out is
  narrated as any other `const` is: where it varies, it becomes a `derived` column. A row given in
  another key order takes the first one's.
- **Which tests are one scenario.** Those whose `scenario({ row })` is the same call, by its file,
  line and column, under the same `test.describe` titles. So a loop around an untitled
  `test.describe(() => { … })`, which gives each row its own `beforeEach` or `test.use`, still
  makes one scenario, and a loop around a titled `test.describe` whose title names the row makes one
  scenario per row.
- **Case IDs** are Vitest's: the values joined with `, `, or the ID `named(…)` gave the row. The
  symbol `named` sets is on the row itself, so such a row is passed whole:

  ```ts
  for (const row of [named('a-euro-short', { euros: 1, served: false }), { euros: 2, served: true }]) {
    const { euros, served } = row;
    test(`Paying ${euros} euros`, scenario({ row }), async ({ page }) => { … });
  }
  ```

- **The order of the cases** is the order the loop declared them, not the one they ran in, which
  `--shuffle` and workers change.
- **`cases(…)` is not exported.** The row is on the test itself, so nothing needs handing over.
- **`groupCases: false`** gives one per-case scenario per row, as under Vitest.

**Titles.** The title's substitutions are read from the source, as a step's are, and follow the
same rules: `${euros}` naming a row key becomes that column's placeholder, and `${served ?
'served' : 'refused'}` on a Boolean row key becomes a phrase pair. Any other substitution fails
the run, as a `$name` naming no row key does under Vitest. The brace tokens for term refs work as
they do there. `$name` and `{name:a|b}` are Vitest's forms: Playwright would print them as
written, and Given.js leaves them as text. When the title is not a literal in the `test` call that
takes the `scenario(…)`, as in a helper that declares tests, each row reports its own per-case
scenario, with a warning.

**Refusals.** The [rejected authoring forms](2026-11-22-typescript-integration-design.md#grouping)
fail the run as they do under Vitest, and so do rows of one scenario with different keys. A loop
whose `scenario()` has no `row` is not refused: its tests have titles of their own and report as
separate scenarios, which is what such a suite shows without Given.js.

**Alternatives.**

- `cases(rows)` as the loop's iterable, remembering the row it last handed out for the next
  `scenario()`. It reads like Vitest and repeats no keys. But the row would travel in hidden state,
  which `forEach`, `map` and an index loop each reach another way, and a missed one silently gives a
  wrong row.
- A `test.for` of our own on the exported `test`. It is a runner function that Playwright lacks, so
  removing Given.js would rewrite the test.

### Projects

Playwright runs each test once per configured project (`chromium`, `firefox`, `webkit`), as
pytest-playwright parametrizes a test by browser. When a scenario's tests ran in more than one
project, `project` is its first parameter: a plain scenario gets a table with one row per project,
and a parameterized one a row per project and row. Case IDs start with it, as pytest's do:
`chromium`, `chromium, 2, true`, `chromium, a-euro-short`. A scenario that ran in one project has
no such column, so a `setup` project adds none to the others. A case's node ID starts with its
project, where the project has a name.

A row key named `project` fails the run when the column is there.

## Runtime capture

**The current test.** `@given-js/playwright` exports `test`, Playwright's `test` extended with an
automatic fixture that takes `testInfo` and sets the current test. The reporter does not match
cases by ID: it reads each case from the result it arrives with (see [Shards](#shards)).

**The row.** `scenario(…)` runs in every process that loads the test file. Its annotation holds
the call site, a key that counts the process's `scenario(…)` calls, the title read from the
source, and the row's printed cells and custom ID, all JSON. A test that is skipped before it
starts reaches no worker, and its annotation still tells the reporter its row. The fixture needs
the row's values themselves, to compare a substitution with its row key, and finds them by the key
of the annotation the worker made itself, as it loaded the file too ([spike 4](#spikes)).

**From worker to reporter.** The automatic fixture attaches the recorded case to the test result
as a JSON attachment named `_given`. It reaches the reporter with the
result. Playwright's HTML report, and its terminal output for a failure, leave out attachments
whose name starts with `_`, and the HTML report annotations whose type does, which is where the
scenario's metadata goes. Each attempt carries its own attachment, so the reporter reads the last
attempt's.

**Titles and rows.** `scenario({ row })` fills the declared title from the row. Where Playwright's title
reads otherwise, the row holds other values than the loop variables the title names, and the run fails:
the report would show the row's.

**Refusals.** A `GivenError` fails its test, and the reporter also finds it in every attempt's
errors, so a retry that passes or a `test.fail` that swallows it still fails the run. Nothing
public tells a fixture where the hooks end and the body begins, so the reporter checks the steps
of hooks: the attachment names the mirrored steps, and one of them under Playwright's `Before
Hooks` that is no `given`, or any under `After Hooks`, fails the run. An `attach` in an
`afterEach` hook opens no step and goes unnoticed. A scenario that passed without an attachment
ran under Playwright's own `test`, and fails the run, naming the import; so does a `test.fail` there. A test with the `@given` tag but no
annotation lost it to an `annotation` of its own, and fails the run too. A refused run writes no
report.

The reporter returns the status `failed` for it. `merge-reports` ignores that status and fails only
when a reporter throws, so there the reporter throws once it has printed the refusals.

**Repeats.** `--repeat-each` runs each test again under a repeat index, and every shard runs the
projects that others name in `dependencies` or `teardown` in full. They are one case: the first run
that failed, or else the first.

**The glossary.** Vitest's runner fails the step that names a term the glossary lacks. Here the
reporter resolves every term as it builds the report, and the run fails then. It writes a Markdown
glossary's generated module as Playwright constructs it, before any test file loads. The `given`
command, which checks that module in CI, stays the Vitest adapter's.

**Shards.** A shard writes no report of its own, as under Vitest. `npx playwright merge-reports`
replays every shard's blob report into the configured reporters, attachments included, so the
reporter builds one report from a sharded run as it does for Vitest. [Spike 3](#spikes) found a
merged run identical to an unsharded one. With `fullyParallel`, Playwright splits a file's tests
across shards, so a shard can run some of a scenario's rows. The merged report holds them all.

Merging blobs of separate full runs, one per operating system say, is not sharding: the reporter
receives every test twice, and `merge-reports` appends a suffix to the second copy's test ID, so
an ID written in the worker no longer matches. Hence the reporter takes each case from the result
its attachment arrived with. The same test at one repeat index twice fails the run with a message
naming it, and a report per environment is the way to keep both. Two projects of one name look the same to the
reporter, and fail with the same message.

Shards may run in another checkout than the one that merges them, a container's say. Playwright moves
its own paths, and not the call sites in our annotation or a stack's. So each recording holds its
test file's path, and the reporter moves the paths that start as that one did.

**Outcomes.** Playwright's add these rows to the TypeScript integration's table:

| Playwright outcome | Status |
|---|---|
| `timedOut` | `failed`, or `error` by the same hook and fixture rules |
| `fixme` | `skipped`, with Playwright's note as `reason` |
| `interrupted`, or cut off by `globalTimeout` | `error` |
| never started: a failed `beforeAll` or serial test, `--max-failures` | `skipped`, with `did not run` as `reason` |

Playwright reports a `test.fail()` that failed with `expectedStatus` `failed`, so `xfailed` is never
guessed. It reports hooks as steps of the category `hook`, which tells `error` from `failed`.

**Tracebacks.** Playwright hands over the stack as text, which the recorder parses line by line
(`at fn (file:line:column)`), as a recorder may parse its own runner's output.

**Identities.** Playwright joins a full name with ` › `, so `id` and `case_identity.node_id` do
too, and a case's node ID puts its project first. A parameterized scenario's `id` takes the title
as the source declares it, `Paying ${euros} euros`, so it stays the same when a row changes, and
its cases' node IDs take the title Playwright formatted.

### Worker-scoped fixtures

Such a fixture is set up once per worker, inside the first test that uses it, so only that test
records its steps, and which test that is depends on how the tests land on workers and shards. A
report would change between runs that changed nothing. pytest-given grafts a wider-scoped fixture's
steps into every test that uses it, as the test starts, since pytest names each test's fixtures. The
reporter does the same: every scenario that uses a worker fixture, directly or through other
fixtures, gets its steps before all of its own, whichever test set it up.

- **Source reading.** The reporter finds what each test uses by reading the source alone, from the
  step trees and test locations Playwright hands it; the workers record nothing new. Core reads two
  things, as it reads a step's template: the fixtures a call's object literal defines, and the names
  a function's first parameter destructures, which Playwright requires that parameter to do and
  parses itself. Where the call site holds a name, Core reads the function that the same file
  declares under that name at its top level.
- **What a test uses directly.** What its function and its `beforeEach` and `afterEach` hooks
  destructure: the function at the test's location, and each hook at the call that declared it,
  where the hook's step in the test's step tree points. Every test-scoped fixture the test uses, an
  automatic one or a hook's too, is set up in the test itself, so its step tree shows them all. A
  case uses what the hooks its step tree shows use, and what its function uses once its hooks ran
  and its fixtures were set up without failing: a case that failed or was skipped before then set
  none of that up, and gets no steps for it. A fixture whose setup began still uses what it
  depends on, which Playwright set up first.
- **What a fixture uses.** The step tree shows each fixture Playwright sets up, titled
  `Fixture "…"`, at the `extend(…)` or `use(…)` call that defined it. The reporter reads that
  call's object literal: each fixture's name, its function (`fn`, `[fn, options]` or a method) and
  its options: `scope` and `auto`, and `title`, which the step's title shows in place of the
  name, each a literal; it passes over the others, such as a `timeout` that is computed. An override without options keeps those of the definition it overrides. A fixture's dependencies are what its
  function destructures; a fixture that names itself uses the definition it overrides. Every user
  fixture a test uses is set up in some test of the run, so every definition the graph needs is
  found. A name without one is Playwright's own fixture, which shows no place and narrates
  nothing, or one that shows no step (below).
- **Names, not test types.** The graph joins every definition of a name the run shows, so two test
  types that define one name differently give the union of their dependencies.
- **Where the steps go.** First in every case that uses the fixture, before its hooks' and other
  fixtures' steps, as pytest-given grafts them. The worker fixtures come in the order a fresh worker
  would set them up: those of the automatic fixtures, then of the `beforeEach` hooks, outermost
  first, then of the function, then of the `afterEach` hooks, innermost first, each in parameter
  order and each fixture's dependencies before it. The test that set a fixture up shows them there
  too, not where it recorded them, so every test that uses it reads alike and the cases of a
  parameter table line up. The recorder nests a helper under the open line of its phase, which may
  be another fixture's or a hook's; the reporter places each step by where Playwright's step tree
  shows it, so a step moves with the fixture it was recorded in, and one recorded elsewhere stays.
- **Which steps.** Those of the first case, in report order, that recorded them as it set the
  fixture up, in every case that uses it, the ones that set it up too: the first of the case's own
  project, and of the same definition, since two test types may define a fixture of one name. A
  case that did not set the fixture up uses the definition its worker set up, which Playwright
  gives every test the worker runs. A fixture that only tests
  without `scenario(…)` set up has no steps to give. Where a fixture's steps hold a value that
  differs between workers, a port say, every case shows the first case's, in a report that would
  differ between runs anyway.
- **What it cannot read.** A function the call site neither holds nor names in its own file, such
  as an imported one, a fixtures object built elsewhere than in the `extend(…)` call, options that
  are no object literal or a `scope`, `auto` or `title` that is no literal, or source that does not
  parse. A test or hook whose function it cannot read counts as using nothing, and a
  fixture as depending on nothing, so a worker fixture reached only through it keeps its steps only
  where it was set up. The reporter warns once for each, naming it and its place, when a scenario
  uses it and the run has a worker fixture that recorded steps. A fixture with `box: 'self'` shows
  no step, so its dependencies go unread without a warning.

An automatic worker fixture, the fixtures it uses, and one only a `beforeAll` uses still record
nothing (see [Open questions](#open-questions)). The test that sets up one only an `afterEach`
hook uses records its steps after the body, where they are refused, as any step there is.

**Alternatives.**

- Wrapping `extend` on the exported `test` to note each fixture's dependencies. Playwright takes
  the frame that calls `extend` as every fixture's location, so its step tree, HTML report and
  fixture errors would point into Given.js.
- Calling Playwright's private `_extend(location, fixtures)` from such a wrapper, with the caller's
  location. Complete, but a private API that any release can change.
- Only the fixtures a test names itself. A test that reaches a worker fixture through another
  fixture would still depend on the distribution, without a warning.
- A public list of a test's fixtures from Playwright. Worth proposing; it would retire the source
  reading.

## The report

`metadata.tools` names `@playwright/test` and its version as the runner, and
`@given-js/playwright` as the recorder.

## Running it

```ts
// playwright.config.ts
reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
```

The options are the Vitest plugin's: `output`, `title`, `formats`, `reportUrl`, `locale` and the
glossary, with paths relative to the Playwright config. `fmt` uses the locale in the workers, which
Playwright starts after it builds its reporters, so the reporter hands it over as `GIVEN_LOCALE`
in the environment they inherit, and the automatic worker fixture passes it to `configure(…)`.

**Shared options live in Core**, as AGENTS.md's settings rule asks of whatever means the same in
every adapter: `output`, `formats`, `title`, `reportUrl`, `locale` and the glossary option with
its code-glossary variant, which `checkGlossary` and `resolvedGlossary` follow. An adapter's options
would extend `ReportOptions` with what is its own; neither has any yet. The fallbacks to
`GIVEN_OUTPUT`, `GIVEN_FORMATS` and `PYTEST_GIVEN_COMMAND` are Core's already (`requestedOutput`,
`requestedFormats`, `pytestGivenCommand`), so this reporter reads them as the Vitest one does.

### The given command

`@given-js/playwright` installs the `given` command too, the same one: `npx given report`,
`citations` and `delta` render and compare a Playwright suite's reports, and `given skills install`
copies the same skills. A project that installs both adapters gets two `given` bins, of which its
package manager links one, so the command is Core's and both bins run it. For the same reason the
skills are one set that speaks of both runners, written in `@given-js/vitest` and copied into
`@given-js/playwright`, where a Playwright suite's setup, loops, hooks, projects and shards have a
reference of their own: two sets that differed would collide in `.claude/skills`.

`given glossary` reads the glossary option where the reporter takes it, from the options of the
`@given-js/playwright/reporter` entry. Playwright has no public way to load its config, so Node
imports it, a TypeScript config through its type stripping; a config that needs Playwright's own
transform fails to load, with Node's message. Without `--config` the command reads each runner's
config it finds, and `--config` picks the runner by the file's name. Each adapter's module imports
its handles from that adapter, since a module importing from the other would load that runner in
the wrong one, so two configs that generate the same module are refused.

## Testing

A small Playwright suite against a static page (`examples/coffee-kiosk/`) writes a golden report
beside the Vitest ones, with a parameterized scenario, two projects and a retried test, and runs
sharded and not. A fixture suite gives a worker fixture's steps to scenarios that use it directly,
through a hook and through a test-scoped fixture defined in another file, under one worker and
several, and warns of a definition it cannot read.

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
4. **Rows from a loop.** *Done*, under Playwright Test 1.65. Every iteration's `scenario(…)` has the
   same call site, in `for…of`, `forEach` and a `test.describe` in the loop. The annotation reaches
   the fixture and the reporter, for a `test.skip` too, and finds the row object in the worker. Two
   tests of one title fail to load.

## Open questions

- **Shared setup.** A `beforeAll` step needs the hook's block, which no public API names.
  Source reading could find the `test.describe` call around the step's call site when the step
  is written in the hook itself, but not in a helper the hook calls.
