# Phase 1 spikes

Throwaway code for the spikes of
[the integration design](../docs/specs/proposed/2026-11-22-typescript-integration-design.md#spikes),
run on Vitest 5.1.2, Vite 8.4.0, Node.js 26.13 and Windows 11. Nothing here ships.

## Spike 1: source reading under Vitest

`source-reading/probe.ts` takes each step's call site four ways and parses the original file with
`oxc-parser` 0.160.0 to find the tagged template there. Its cases cover TypeScript and plain
JavaScript test files: a `beforeEach` step, types on the step's line, lines that the transform
removes, multi-line templates, `€`, emoji and CJK before a step on its line, the same text at two
call sites, ``.Then`…` `` chains, a helper in another module, a loop and `test.for`. That is 44 calls.

```bash
SPIKE_MODE=forks pnpm exec vitest run --config spike/source-reading/vitest.config.ts
SPIKE_MODE=native SPIKE_NATIVE=1 pnpm exec vitest run --config spike/source-reading/vitest.config.ts
node spike/source-reading/summarize.ts
```

Call sites the parsed file located correctly:

| Mode | Raw V8 frame | `module.findSourceMap` | `util.getCallSites({ sourceMap: true })` | Stack text |
|---|---|---|---|---|
| Vite module runner (default), forks | 1/44 | 0/44, no map | 1/44 | **44/44** |
| the same, Node's source maps switched on in a setup file | 1/44 | 0/44, no map | 1/44 | **44/44** |
| threads, vmForks (Node's maps on) | 1/44 | 0/44 | 1/44 | **44/44** |
| `experimental.viteModuleRunner: false` | **44/44** | 0/44, `?vitest=` in the URL | **44/44** | **44/44** |
| `node:test`, Node 26 type stripping (12 calls) | **12/12** | 0/12 | **12/12** | **12/12** |
| Playwright Test 1.65.1 (17 calls) | 0/17 | 0/17 | 0/17 | **17/17** |

- **Under Vite's module runner**, Vitest evaluates each module with `vm.runInThisContext` and maps
  frames in Vite's own `Error.prepareStackTrace` interceptor. Node never registers those maps, even
  with `module.setSourceMapsSupport(true)` before the test files load. A structured frame carries
  the transformed position. Even a `.js` file is off by two lines, from Vite's import rewriting.
  The only public route to the original position is the `stack` text, which Vite's interceptor
  writes. Vitest reads its own task locations the same way (`findTestFileStackTrace`).
- **Under the native module runner**, Node strips types in place, so the raw frame is already the
  original position, and the stack text agrees with it.
- **Other runners agree.** `node:test` strips types in place, as Vitest's native runner does. Playwright Test transforms files with Babel and maps stack traces in its own `Error.prepareStackTrace`, as Vite does, so only the stack text is right there. `cases-other/` holds both suites:
  `SPIKE_MODE=node-test node --test spike/source-reading/cases-other/steps.node.test.ts` and
  `SPIKE_MODE=playwright pnpm exec playwright test --config spike/source-reading/playwright.config.ts`.
- **One reader serves all of them.** It captures one frame (`Error.stackTraceLimit = 1`) with
  `Error.captureStackTrace(holder, Step)`, reads `file:line:column` from the last line of the
  `stack` text (a path or a `file://` URL, with Vitest's `?vitest=` query dropped), takes the
  innermost `TaggedTemplateExpression` containing that offset, and checks its quasis against
  `strings.raw`. V8's columns and oxc-parser's offsets are both UTF-16, so `€`, emoji and CJK
  before a step need no conversion.
- **The `scenario(…)` call** maps the same way. Its enclosing `test` or `test.for` call yields the
  title as declared (`paying $euros`). A template literal title without holes reads as a
  `TemplateLiteral`, not a `Literal`.

**Cost.** `generate-bulk.ts` writes 40 files with 59 tests each (49 tests of 3 steps and one
`test.for` of 10 rows with 2 steps): 2,360 tests, 5,960 call sites and 6,680 step calls. The
figures are the means of three runs on 16 cores, with `reader.ts`:

| Variant | Vitest duration | Time in the tag, summed over workers | Of which: stack | Parse | Lookup |
|---|---|---|---|---|---|
| tag does nothing | 630–675 ms | 2 ms | | | |
| read, cached on `strings` | 677–706 ms | 438 ms | 192 ms | 211 ms | 16 ms |
| read, no cache | 705–729 ms | 477 ms | 208 ms | 233 ms | 17 ms |
| native module runner, cached | 1.06 s (runner) | 286 ms | 49 ms | 183 ms | |

That is about 73 µs per call site under Vite: 32 µs for one Vite-mapped frame, 5 ms per file for
reading, parsing and walking it, and 3 µs for the lookup. The wall clock grows by 30–60 ms, which
is 5–8%. The `strings` cache saves only repeated calls, here the 720 `test.for` calls. With the
default isolation each test file re-imports Core, so the caches last one file.

## Spike 4: the row of a `test.for` case

`test-for-row/` prototypes the adapter's side. Vitest 5.1.2 keeps the row only in a closure:
`cases.forEach((item, idx) => test(title, options, (ctx) => handler(item, ctx)))`. Nothing on the
task, its context or its `meta` holds it, and a custom runner's hooks see tasks, not rows.

```bash
pnpm exec vitest run --config spike/test-for-row/vitest.config.ts
SPIKE_NO_SOURCE=1 pnpm exec vitest run --config spike/test-for-row/vitest.config.ts
```

**The chosen route: `test.for(cases(rows))(title, scenario(), body)`.** `cases(…)` returns its
rows unchanged and hands them to the next `scenario(…)` call, which JavaScript evaluates after it.
`scenario(…)` puts a scenario ID, a string, in the documented `meta` option. Every case of one
`test.for` carries that ID, and a case's position among the siblings carrying it is its row index,
since Vitest registers the cases in row order. Every variant tried resolves its row: `test.for`,
`it.for`, `test.each`, rows from a variable, equal rows, a single row, a spread
`{ ...scenario(), timeout }`, `skip`, `concurrent`, `test.extend(…).for` and nested
`describe` blocks. Each case's row reaches the reporter through `task.meta`.

**Misuse fails loudly.**

| Misuse | With source reading | Without it |
|---|---|---|
| `test.for(rows)` without `cases(…)` | collection error at the `scenario(…)` line | each case fails: several cases share a scenario but have no rows |
| the same with a single row | collection error at the `scenario(…)` line | **not caught**: reports as a plain scenario |
| `cases(…)` away from its `test.for`, a plain scenario next | collection error at the `cases(…)` line | the cases fail on the row count |
| `cases(…)` that no `scenario(…)` takes | file error at the `cases(…)` line, from the setup file's `beforeAll` | the same, without the line |

With source reading, `scenario(…)` reads its own call site, takes the enclosing call, and checks
that a `test.for(…)` or `test.each(…)` there has a `cases(…)` call as its argument, the one
whose rows are pending.

**Rejected: wrapping `test.for`, `test.each` and `extend` from the setup file** (commit
`ac598ed`). It gives the rows with test files untouched, but relies on Vitest internals: the
non-enumerable `test.fn`, and chains that copy its properties when they are created.

## Spikes 2, 3 and 5: a custom runner

`runner/` answers all three with one piece: a custom runner (`test.runner`, Vitest's documented
[Runner API](https://vitest.dev/advanced/runner)) that extends the `TestRunner` Vitest 5 exports
from `vitest` and overrides only documented hooks. A setup file cannot answer them: its
`beforeEach` runs first, not last, nothing marks where the body starts, and it sees no
`describe` block's `beforeAll`. `recorder.ts` stands in for Core's recorder. Each case carries
its expectation in `meta`, and `reporter.ts` checks it.

```bash
pnpm exec vitest run --config spike/runner/vitest.config.ts
```

The results are the same under the forks, threads and vmThreads pools and the native module runner.

- **The runner's hooks, in the order Vitest calls them for one test:** `onBeforeRunTask`, then
  `aroundEach`'s setup, `onBeforeTryTask` (once per attempt), the `beforeEach` hooks, `runTask`
  (which replaces Vitest's call of the test function and runs only once every `beforeEach` hook
  passed), the test-scoped fixtures and the body, `onTaskFinished` (after the body's error is
  recorded), `afterEach` hooks, cleanups, fixture teardown and `onTestFinished`, and
  `onAfterRetryTask`. Suites get `onBeforeRunSuite` before their `beforeAll` hooks and
  `onAfterRunSuite` after their `afterAll` hooks.
- **State lives on `globalThis`.** Vitest loads the runner once per worker and re-imports the
  recorder for every test file, so a module-level variable in the recorder is not the runner's.

### A runner the project configured

Vitest has one `runner` slot. When a project or a tool already fills it, Given.js's runner extends
that runner instead of Vitest's `TestRunner`: it imports the class named in `GIVEN_BASE_RUNNER`
with a top-level `await` and uses it as its base, and calls the base's `runTask` and
`onTaskFinished`, which Vitest's `TestRunner` leaves undefined, when it has them. The plugin would
move `test.runner` into that variable, which workers inherit.

```bash
SPIKE_BASE=1 pnpm exec vitest run --config spike/runner/vitest.config.ts
```

`base-runner.ts` overrides the same hooks, `runTask` included, and stamps each in `meta`. With it
as the base, every check gives the same result as without it, under Vite's module runner and the
native one, and the base's hooks run where Vitest would run them alone: all of them in 32 tests, no
`runTask` where a `beforeEach` failed, only `onBeforeRunTask` where `aroundEach` failed, twice in
a retried test, none under a failed `beforeAll`. It is about 15 lines. A base that does not extend
Vitest's `TestRunner` lacks the methods Given.js's runner calls through to, so those calls would
need to be optional.

### Spike 2: hook errors

The runner marks whether `runTask` ran and counts the task's errors at `onTaskFinished`, and the
reporter derives the status from that:

| Error from | Status | |
|---|---|---|
| `beforeEach`, its timeout, `aroundEach` before the test | `error` | the body never started |
| the body: a throw, an assertion, only a soft assertion, a timeout | `failed` | |
| `afterEach`, a `beforeEach` cleanup, `onTestFinished`, fixture teardown, after a passing body | `error` | errors only after `onTaskFinished` |
| `afterEach` after a failing body | `failed` | |
| a test-scoped fixture's setup, auto or not | **`failed`** | runs inside the test function |
| a `beforeAll` hook | `error` | Vitest marks the tests skipped and leaves the error on the suite |
| a retry that passes | `passed` | the last attempt's `meta` replaces the first's |
| `test.fails` whose `beforeEach` failed | `error` | Vitest reports it **passed**, as for a failing body |

**Fixture setup is the gap.** Vitest resolves test-scoped fixtures inside the test function it
hands `runTask` ("treat fixture setup error as test failure", in its source). Only the raw stack
tells them apart, by Vitest's internal `resolveFixtureFunction` frame, which the mapped frames
drop. Fixtures a `beforeEach` hook uses are set up in that hook and record `error`.

### Spike 3: shared steps

The runner keeps a stack of running suites (`onBeforeRunSuite` and `onAfterRunSuite`). A step with
no test current belongs to the innermost running suite, whose `beforeAll` hooks are the ones
running. Each attempt collects its ancestors' shared steps, outermost first. Right: the file's own
`beforeAll`, nested blocks, a block without a hook (inherits its parents'), a `beforeAll`
declared after a test, an `await` before the step, a step in a helper, several steps in one hook.

- **A step in `afterAll`** raises: once a block's first child has started, its `beforeAll` hooks
  are over.
- **Concurrent blocks break it.** Children of `describe.concurrent`, and sibling
  `describe.concurrent` blocks, run at once, so the stack's top is any of them. The runner detects
  it: a block that starts while the stack's top is not its parent.
- **File-scoped fixtures** are set up inside the first test that uses them, so their steps land in
  that test alone, and nothing tells them from that test's code.

### Spike 5: soft assertions per step

`expect.soft` pushes its error onto `task.result.errors` when it fails. Each step that opens, and
`onTaskFinished`, gives the errors added since the last step opened to the step open until then.
Right: one failure per step, before the first step, several in one step, awaited soft assertions
(`resolves` and a rejection), a soft failure then a thrown error in a later step, the thrown error
in the last step, a soft failure in a `beforeEach` step, and a retry (the last attempt's errors).

## Spike 6: merged shards

```bash
pnpm exec vitest run --config spike/runner/vitest.config.ts --shard=1/2 --reporter=blob
pnpm exec vitest run --config spike/runner/vitest.config.ts --shard=2/2 --reporter=blob
SPIKE_OUT=out/merged.json pnpm exec vitest --config spike/runner/vitest.config.ts --merge-reports=spike/runner/.vitest/blob
```

The merged run hands the reporter the same 39 tests as an unsharded run, with the same IDs, states,
`meta` (written in `onAfterRetryTask`, after every hook), suite errors and `fails` options: the
two `report.json` files are identical. Vitest shards by test file, so the cases of one `test.for`
never land on different shards.

## Playwright spikes 2 and 3

The spikes of [the Playwright spec](../docs/specs/proposed/2026-11-27-typescript-playwright-design.md#spikes),
on Playwright Test 1.65.1 with two projects, one retry and `fullyParallel`. No browser is needed:
the cases use no `page`. `playwright/recorder.ts` has step lines and `.helper`, which wraps each
call in `test.step(text, fn, { location })`. `playwright/fixtures.ts` extends `test` with an
automatic fixture that starts the recorder and attaches the case as `_given-js.case`.
`playwright/reporter.ts` compares each attempt's helper tree with Playwright's `test.step` tree
and writes what a Given.js reporter would read.

```bash
SPIKE_CONTEXT=stack pnpm exec playwright test --config spike/playwright/playwright.config.ts
SPIKE_CONTEXT=als pnpm exec playwright test --config spike/playwright/playwright.config.ts
SPIKE_LINE_MARKS=step SPIKE_CONTEXT=als pnpm exec playwright test --config spike/playwright/playwright.config.ts --project alpha
```

### Spike 2: `.helper` under `test.step`

- **The trees agree** for a helper inside a step line, helpers in helpers, recursion three deep, a
  helper of another phase (a sibling in both), a helper in `beforeEach`, a failing helper, a soft
  failure inside a helper, a retry and `test.fail`.
- **Except under `Promise.all`** when the recorder keeps helper frames on a stack: the second
  helper nests inside the first, while Playwright, which follows the async call tree, shows them
  as siblings. Keeping the frame in an `AsyncLocalStorage` (`SPIKE_CONTEXT=als`) makes all of them
  agree, and soft failures still go to the right step.
- **Location.** Without the `location` option every step points at the wrapper inside the
  recorder. Reading the helper's caller from the stack text, as source reading does, puts each
  step on its call site. `box: true` then reports a helper's error at the call site instead of
  the line that threw.
- **Parameter names.** Babel drops the parentheses of a lone arrow parameter
  (`amount => …`). The names survive, so the recorder parses the function's text (oxc-parser on
  `(${fn})`) rather than matching it.
- **A sync helper** returns a promise once wrapped, since `test.step` always does.
- **Step lines in Playwright's views.** An unawaited, empty `test.step` per step line shows in
  Playwright's step tree in order, nested in the helper whose call opened it, with no warning. An
  annotation per step line also arrives, but annotations hold no order relative to steps.

### Setup

- **A worker-scoped fixture** is set up inside the first test that uses it, after the automatic
  fixture, so its step lands in that test, as a Vitest file fixture's does.
- **`beforeAll`** runs before the test's fixtures, so no case is current. `test.info()` there
  names the block's first test, and in `afterAll` its last. Nothing public names the hook's own
  block.

### Spike 3: merged shards

```bash
SPIKE_CONTEXT=als SPIKE_OUT=spike/playwright/out/unsharded.json pnpm exec playwright test --config spike/playwright/playwright.config.ts
SPIKE_CONTEXT=als SPIKE_BLOB=out/blob-1 pnpm exec playwright test --config spike/playwright/playwright.config.ts --shard=1/2
SPIKE_CONTEXT=als SPIKE_BLOB=out/blob-2 pnpm exec playwright test --config spike/playwright/playwright.config.ts --shard=2/2
# copy both zips into out/blobs, then
SPIKE_OUT=spike/playwright/out/merged.json pnpm exec playwright merge-reports --reporter ./spike/playwright/reporter.ts spike/playwright/out/blobs
```

- **Shards merge exactly.** The merged run hands the reporter the same 36 attempts as the
  unsharded one: test IDs, the reserved attachment of every attempt, step trees and locations,
  statuses, retries, annotations and tags.
- **Separate runs do not.** Merging two full runs (one per operating system, say) hands the
  reporter every test twice. `merge-reports` appends the blob's index to the second copy's test ID
  (`IdsPatcher`), so the ID written in the worker no longer matches. The reporter has to key a
  case by the `TestCase` the attachment arrived with, never by an ID inside it.
- **Hidden from Playwright's reports.** Its HTML report leaves out attachments and annotations
  whose name starts with `_`, and so does the terminal's failure output for attachments.
