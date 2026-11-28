# Vitest MVP, part 1: recording and the report — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vitest suite that uses `scenario(…)`, step lines, helpers, `attach`, `cases` and `named`
writes a schema-valid v1 `report.json`, with plain and per-case scenarios, outcomes, tracebacks,
identities and unique slugs.

**Architecture:** Core records steps in the worker against a current-test slot on `globalThis`
and reads each hole's source text from the mapped stack text. The Vitest adapter's runner sets
the slot per attempt and writes the recorded case into `task.meta`. Its reporter turns every
scenario's last attempt into a report scenario and writes the JSON. Grouping into parameter
tables, title tokens and term refs are part 2 (a plan written once this lands); until then a
`test.for` scenario reports one per-case scenario per row, exactly what `groupCases: false` does.

**Tech Stack:** TypeScript 6.0 (erasable syntax), Vitest 5.1.2, oxc-parser 0.160.0, Ajv (tests
only), pnpm workspace.

**Spec:** `docs/specs/proposed/2026-11-22-typescript-integration-design.md`. Prior art to port
from: the spike branch `spike/phase-1` (`spike/runner/`, `spike/source-reading/reader.ts`,
`spike/test-for-row/`) and pytest-given at `../pytest-given` (branch `multi-language-support`):
`docs/site/schemas/report-v1.schema.json`, `src/pytest_given/model/narration.py`,
`src/pytest_given/report/slugs.py`, `src/pytest_given/plugin/node_ids.py`.

## Global Constraints

- Node.js 22.12 or later; ESM only; erasable syntax only (no `enum`, `namespace`, parameter properties).
- Relative imports name the `.ts` file. Versions pinned exactly; a version too recent for pnpm is replaced by an older release.
- `@given-js/core` imports no test runner. Every package `src/` imports is in its own `package.json`.
- Removing Given.js from a test is deleting lines: no step returns a value a test needs, no callback, no replaced runner function.
- The report's `$schema` is `https://nwilbert.github.io/pytest-given/latest/schemas/report-v1.schema.json`, `metadata.kind` `report`, `schema_version` `1`.
- Paths stored in a report are POSIX and relative to the project root (the directory holding the `package.json` nearest Vitest's config file).
- Everything passes on Windows, macOS and Linux; no hardcoded path separator.
- `pnpm check` passes before every commit. Commit messages: one line, no trailers, scope prefix allowed.
- TDD: each task's tests come first. Doc comments only for what the code cannot say.

## Review Focus

1. **A step called outside any test or in a non-scenario test** (module top level, an unawaited promise after the test ended): records nothing and warns once, never throws. → Task 4 test `warns once for a step outside any test`.
2. **A test file on a path with spaces or non-ASCII characters, and on Windows (`C:\…`, `file:///C:/…`)**: call sites still parse. → Task 3 test `parses Windows paths, file URLs and the ?vitest= query`.
3. **A value the printer cannot stringify plainly** (a cyclic object, a `Symbol`, a function, `-0`, `NaN`, a `Map`): renders without throwing, the same on every machine. → Task 2 test `renders awkward values without throwing`.
4. **Two scenarios with the same title in one block, and two `test.for` rows with equal values**: unique `id`s (` (2)` suffix, with a warning) and unique case IDs (`2, true (2)`). → Task 8 tests.
5. **An `output` directory that does not exist yet, or no `output` at all**: created; nothing written without one. → Task 9 tests.

---

## File structure

```
packages/core/src/
  index.ts            authoring API re-exports: Given, When, Then, attach, fmt, literal, cases, named,
                      plus what adapters use (recorder, report building)
  schema.ts           report v1 types, REPORT_SCHEMA_URL
  capture.ts          the recorded (worker) model, JSON-serializable
  printer.ts          printValue, fmt, literal
  source/call-site.ts captureCallSite
  source/parse.ts     parsed-file cache, findTaggedTemplate, findScenarioCall, functionParams
  recorder.ts         current-test slot, per-test recorder, helper frames (AsyncLocalStorage)
  steps.ts            Given/When/Then tags, .helper, .Then chain, attach
  cases.ts            cases, named, the pending-rows hand-off, rowsFor
  report/errors.ts    ErrorInfo from a runner-neutral error
  report/identity.ts  id, case identity, suite, slug parts
  report/slugs.ts     uniqueSlugs (port of pytest-given's)
  report/build.ts     buildReport(results, context): Report
  report/metadata.ts  tools, project, commit sha
  report/write.ts     writeReport(report, dir)
packages/core/test/   one test file per module, plus fixtures/report-v1.schema.json (vendored)
packages/vitest/src/
  index.ts            re-exports Core's authoring API and scenario
  scenario.ts         scenario(options): TestOptions
  runner.ts           GivenRunner (default export), extends a configured runner or TestRunner
  reporter.ts         GivenReporter: Vitest results → Core's ScenarioResult → report
  plugin.ts           given(options): Vite plugin
packages/vitest/test/ unit tests, and e2e.test.ts running examples/ through the Vitest CLI
examples/coffeeshop/  coffeeshop.test.ts, vitest.config.ts, report.json (golden)
examples/coffeeshop-js/ coffeeshop.test.js, vitest.config.js, report.json (golden)
```

## Shared types

These cross task boundaries; every task uses these names exactly.

```ts
// core/src/schema.ts: the report, field for field as report-v1.schema.json (snake_case kept)
export const REPORT_SCHEMA_URL =
  'https://nwilbert.github.io/pytest-given/latest/schemas/report-v1.schema.json';
export type Status = 'passed' | 'failed' | 'error' | 'skipped' | 'xfailed';
export type Phase = 'given' | 'when' | 'then';
export interface Report {
  $schema: string;
  metadata: Metadata;
  scenarios: Scenario[];
  glossary: Glossary | null;
  stories: Story[];
}
// … Metadata, Tool, Scenario, Step, Narration, NarrationPart (Literal | Value | Placeholder | TermRef),
// Attachment, AttachmentRef, ParameterTable, ParameterColumn, ParameterCase, CaseIdentity,
// ErrorInfo, ErrorCause, TracebackFrame, SourceLocation, Pin, Glossary, Story: one interface each.

// core/src/capture.ts: what crosses from worker to reporter in task.meta
export type CapturedPart =
  | { kind: 'literal'; value: string }
  | {
      kind: 'value';
      rendered: string;
      expression: string | null;
      literal: boolean;
      phrases: { true: string; false: string } | null;
      rowRendered: string | null;
    };
export interface CapturedNarration {
  parts: CapturedPart[];
  holes: boolean;
} // holes: false for a plain string or a template without holes
export interface CapturedAttachment {
  label: string;
  content: string;
  contentType: 'text' | 'json';
}
export interface CapturedStep {
  phase: Phase;
  narration: CapturedNarration;
  children: CapturedStep[];
  attachments: CapturedAttachment[];
}
export interface CapturedCase {
  steps: CapturedStep[];
  warnings: string[];
  unread: string[];
} // unread: call sites whose source could not be read, with the reason
export interface ScenarioMeta {
  scenarioId: string;
  tags: string[];
  groupCases: boolean;
  title: string | null;
  source: SourceLocation | null;
  rowKeys: string[] | null;
}

// core/src/report/build.ts: what an adapter hands Core per test, after the run
export interface ScenarioResult {
  testId: string; // the runner's own ID, for ordering and duplicate detection
  file: string; // absolute path of the test file
  describes: string[]; // enclosing describe titles, outermost first
  title: string; // as the runner formatted it
  meta: ScenarioMeta;
  row: { values: Record<string, unknown>; customId: string | null; index: number } | null;
  status: Status;
  reason: string | null;
  error: RunnerError | null; // the first error
  further: RunnerError[];
  durationMs: number;
  recorded: CapturedCase | null;
}
export interface RunnerError {
  name: string;
  message: string;
  frames: { file: string; line: number; column: number; func: string }[];
  diff: string | null;
  cause: RunnerError | null;
}
export interface BuildContext {
  root: string;
  title: string | null;
  reportUrl: string | null;
  tools: Tool[];
  commitSha: string | null;
  project: string;
  timestamp: string;
}
```

---

### Task 1: Report types and schema validation in tests

**Files:**

- Create: `packages/core/src/schema.ts`, `packages/core/test/fixtures/report-v1.schema.json` (copied from `../pytest-given/docs/site/schemas/report-v1.schema.json`), `packages/core/test/validate.ts`, `packages/core/test/schema.test.ts`
- Modify: `package.json` (devDependency `ajv`, pinned), `packages/core/src/index.ts`

**Interfaces:**

- Produces: every type in `schema.ts` (see Shared types); `validateReport(report: unknown): string[]` in `test/validate.ts` (Ajv 2020 errors as `instancePath message` lines, empty when valid), used by every later test that builds a report.

- [ ] **Step 1: Write the failing test** `schema.test.ts`: `validateReport(minimalReport)` returns `[]` for a report with one passed scenario (`id: 'a.test.ts > t'`, `suite: ['a.test.ts']`, `slug: 'a/t'`, no steps) typed as `Report`; returns a non-empty list when `slug` is `'a b'`.
- [ ] **Step 2: Run** `pnpm exec vitest run packages/core/test/schema.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Write `schema.ts`** with one interface per `$defs` entry, field names exactly as the JSON Schema, and `validate.ts` with Ajv's 2020-12 build (`ajv/dist/2020`). Note the vendored schema's source commit in the fixture's sibling `README` line inside `validate.ts`'s header comment.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `core: report v1 types, validated against pytest-given's schema in tests`

### Task 2: The value printer, `fmt` and `literal`

**Files:**

- Create: `packages/core/src/printer.ts`, `packages/core/test/printer.test.ts`

**Interfaces:**

- Produces: `printValue(value: unknown): string`; `fmt(value: number | bigint | Date, format: Intl.NumberFormatOptions | Intl.DateTimeFormatOptions | ((value: never) => string)): Formatted`; `literal(value: unknown): Literal`; `type Formatted = { readonly [FORMATTED]: true; value: unknown; text: string }`; `type Literal = { readonly [LITERAL]: true; value: unknown }`; `isFormatted(x)`, `isLiteral(x)`; `setLocale(locale: string)` (default `'en-US'`).

- [ ] **Step 1: Failing tests**: `printValue('a b')` → `'a b'`; `printValue(2)` → `'2'`; `printValue(10n)` → `'10'`; `printValue(true)` → `'true'`; `printValue(null)` → `'null'`; `printValue(undefined)` → `'undefined'`; `printValue(new Date('2026-01-02T03:04:05Z'))` → `'2026-01-02T03:04:05.000Z'`; `printValue({ a: 1, b: [1, 2] })` → `"{ a: 1, b: [ 1, 2 ] }"`. `fmt(2, { minimumFractionDigits: 2 }).text` → `'2.00'`; `fmt(2, (n: number) => n.toFixed(1)).text` → `'2.0'`; `fmt(new Date('2026-01-02T00:00:00Z'), { year: 'numeric', timeZone: 'UTC' }).text` → `'2026'`. Test `renders awkward values without throwing`: a cyclic object, `Symbol('s')`, `() => 1`, `-0`, `NaN`, `new Map([[1, 2]])` each return a non-empty string.
- [ ] **Step 2: Run**, expect FAIL.
- [ ] **Step 3: Implement.** Objects go through `util.inspect(value, { colors: false, depth: 4, breakLength: Infinity, compact: true, sorted: false })`.
- [ ] **Step 4: Run**, expect PASS.
- [ ] **Step 5: Commit** `core: one value printer, fmt and literal`

### Task 3: Source reading

**Files:**

- Create: `packages/core/src/source/call-site.ts`, `packages/core/src/source/parse.ts`, `packages/core/test/source.test.ts`, fixtures under `packages/core/test/fixtures/source/` (a `.ts` and a `.js` file with tagged templates, a `test(…)` and a `test.for(cases(…))(…)` call)
- Modify: `packages/core/package.json` (dependency `oxc-parser` `0.160.0`)

**Interfaces:**

- Produces:
  - `interface CallSite { file: string; line: number; column: number }`, `captureCallSite(below: Function): CallSite | null` (one frame, `Error.stackTraceLimit = 1`, read from the `stack` text's last line; accepts a path or `file://` URL; drops a `?…` query).
  - `parseCallSiteLine(line: string): CallSite | null` (exported for tests).
  - `type HoleShape = { kind: 'name' | 'expression'; text: string } | { kind: 'phrase'; name: string; whenTrue: string; whenFalse: string } | { kind: 'fmt'; text: string } | { kind: 'literal'; text: string }` (`fmt`/`literal` carry the source text of their first argument).
  - `readTemplate(site: CallSite, raw: readonly string[]): { holes: HoleShape[] } | { unread: string }`: innermost `TaggedTemplateExpression` containing the position whose quasis' raw text equals `raw`; `unread` names the reason (`cannot read <file>`, `no tagged template at <file>:<line>:<col>`, `the template at … no longer matches`).
  - `readScenarioCall(site: CallSite): { title: string | null; table: 'for' | 'each' | null; casesArgument: { start: number } | null; at: string } | { unread: string }`: the `test`/`test.for(…)`/`test.each(…)` call whose arguments contain the `scenario(…)` call at `site`; `title` is the first argument when it is a string literal or a template literal without holes.
  - `nodeStartAt(site: CallSite, callee: string): number | null`: start offset of the call named `callee` at `site` (for matching a `cases(…)` call to its `test.for`).
  - `functionParams(fn: Function): string[] | null` (parses `(${fn.toString()})`; `null` for a destructured parameter).
  - Parsed files cached per path; results cached on the `strings` object in Task 5's tags, not here.

- [ ] **Step 1: Failing tests**: `parses Windows paths, file URLs and the ?vitest= query`: `parseCallSiteLine('    at C:\\Users\\a b\\x.test.ts:3:7')` → `{ file: 'C:\\Users\\a b\\x.test.ts', line: 3, column: 7 }`; `'at fn (file:///C:/Users/x%20y/t.test.ts?vitest=1:10:2)'` → file `fileURLToPath` of the URL, line 10, column 2; `'at /home/u/t.test.ts:1:1'` → as written. `readTemplate` on the fixture: ``When`I pay ${euros} €` `` → `[{ kind: 'name', text: 'euros' }]`; `${served ? 'is served' : 'is refused'}` → phrase with `name: 'served'`; `${order.total}` → `{ kind: 'expression', text: 'order.total' }`; `${fmt(price, { minimumFractionDigits: 2 })}` → `{ kind: 'fmt', text: 'price' }`; `${literal(name)}` → `{ kind: 'literal', text: 'name' }`; a step after `€`, an emoji and CJK on the same line still matches; a wrong `raw` gives `unread`. `readScenarioCall` on `test('Buying a coffee', scenario(), …)` → title `'Buying a coffee'`, table `null`; on `test.for(cases(rows))('Paying for a coffee', scenario(), …)` → table `'for'`, `casesArgument` set. `functionParams((amount: number) => amount)` under a Babel-like text `amount => amount` → `['amount']`; `async function f(a, b = 2) {}` → `['a', 'b']`; `({ a }) => a` → `null`.
- [ ] **Step 2: Run**, expect FAIL.
- [ ] **Step 3: Implement**, porting `spike/source-reading/reader.ts` and `spike/test-for-row/source.ts`. Offsets: line starts table, `offset = lineStart[line - 1] + column - 1` (V8 and oxc both count UTF-16).
- [ ] **Step 4: Run**, expect PASS.
- [ ] **Step 5: Commit** `core: read call sites from the stack text and holes from the parsed source`

### Task 4: The recorder

**Files:**

- Create: `packages/core/src/recorder.ts`, `packages/core/test/recorder.test.ts`

**Interfaces:**

- Consumes: `capture.ts` types (write `capture.ts` in this task).
- Produces:
  - `startTest(identity: { testId: string; scenario: boolean; row: Record<string, unknown> | null }): void` and `finishTest(errored: boolean): CapturedCase | null` (null for a non-scenario test). An attempt starting while one is current throws `Error` naming `test.concurrent`.
  - `currentRecorder(): Recorder | null`, where `Recorder` has `openLine(phase: Phase, narration: CapturedNarration, chainThen?: CapturedNarration): void`, `attach(a: CapturedAttachment): void`, `runHelper<R>(phase: Phase, narration: CapturedNarration, fn: () => R): R` (returns a promise when `fn` does, settling the step then), `row`, `warn(message: string)`, `unread(reason: string)`.
  - `warnOnce(key: string, message: string): void` → `process.emitWarning` once per key per worker.
  - The slot lives at `globalThis[Symbol.for('given-js.current')]`, since the runner and each test file import separate Core instances.
- Rules (spec, Steps / Helpers / Recorders): a line closes the open step of its frame and opens a sibling; a helper of the same phase as its frame's open step nests in it, another phase closes it and follows as a sibling; lines inside a helper nest in the helper's step; the step open before a helper call is open again after it; a step of another phase opened inside a helper throws; frames travel in an `AsyncLocalStorage`. `.Then` on a `When`: when the test finishes with `errored === false` or another step opened after it, a sibling `then` step follows; when the test errored while it was the last open step, only the `when` stays. `attach` with no step open throws.

- [ ] **Step 1: Failing tests**: lines become siblings; helper nesting (same phase nests, other phase follows, lines inside nest, the outer step reopens after the call); `two helpers under Promise.all are siblings`; `When…Then` with `finishTest(false)` gives `[when, then]`, with `finishTest(true)` gives `[when]`; `attach` with no step throws `attach() needs an open step`; `warns once for a step outside any test`: `currentRecorder()` is `null` and a second call does not warn again (spy on `process.emitWarning`); `startTest` twice throws a message containing `test.concurrent`; a non-scenario test's `finishTest` returns `null`.
- [ ] **Step 2: Run**, expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run**, expect PASS.
- [ ] **Step 5: Commit** `core: a per-test recorder whose helper frames follow the async call tree`

### Task 5: Step tags, helpers and `attach`

**Files:**

- Create: `packages/core/src/steps.ts`, `packages/core/test/steps.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**

- Consumes: Tasks 2–4.
- Produces: `Given`, `When`, `Then`: each callable as a tag or with a string, returning `{ Then: Tag }` from `When` only (the chain) and `void` otherwise; `Given.helper(text, fn)` and likewise, returning a function with `fn`'s parameters whose result is `fn`'s; `attach(label: string, content: unknown): void`.
- Narration parts: literal parts from `strings` (cooked), one `value` part per hole. Per hole: `rendered` = `printValue(value)`, or `Formatted.text`, or the chosen phrase for a phrase hole; `expression` from Task 3's shape (`name`/`expression` text, the phrase's name, `fmt`/`literal`'s argument); `literal: true` for `literal(…)`; `phrases` for a phrase shape; `rowRendered` = when `expression` names a key of the recorder's row, that row value rendered the way this hole renders (the formatter for `fmt`, the phrase for a phrase, the printer otherwise), else `null`. A source read failure sets every `expression` to `null` and calls `recorder.unread(reason)`. Results of `readTemplate` cache on the `strings` object (`WeakMap`).
- Helper text: `{name}` placeholders resolved against `functionParams(fn)` when the helper is defined; a placeholder naming no parameter or a destructured parameter throws at definition: `When.helper: {amount} names no parameter of the function`.
- `attach`: string → `text`; `Uint8Array`/`Buffer` → throws `images arrive with the Playwright spec`; anything else → `json` via `JSON.stringify(content, null, 2)`. A non-string label throws `attachment labels are plain text`.

- [ ] **Step 1: Failing tests** (run inside `startTest`/`finishTest`): ``When`I pay ${euros} €` `` with `euros = 2` records parts `[literal 'I pay ', value { rendered: '2', expression: 'euros' }, literal ' €']`, `holes: true`; `When('I buy a coffee')` records one literal and `holes: false`; a phrase hole with `served = false` renders `'is refused'` and `phrases { true: 'is served', false: 'is refused' }`; `fmt` renders `'2.00'` with expression `'price'`; a row `{ euros: 2 }` gives `rowRendered: '2'`; ``When`a`.Then`b` `` records the chain; `When.helper('I insert {amount} coins', (amount: number) => …)(3)` records `I insert 3 coins` with a value part whose expression is `amount`; a misnamed placeholder throws at definition; `attach('Receipt', 'x')`, `attach('State', { a: 1 })` give `text` and `json` (`'{\n  "a": 1\n}'`).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `core: Given, When and Then as tags and helpers, and attach`

### Task 6: `cases`, `named` and `scenario`

**Files:**

- Create: `packages/core/src/cases.ts`, `packages/core/test/cases.test.ts`, `packages/vitest/src/scenario.ts`, `packages/vitest/test/scenario.test.ts`
- Modify: `packages/vitest/src/index.ts`, `packages/vitest/package.json` (exports `./plugin`, `./runner`, `./reporter` beside `.`)

**Interfaces:**

- Produces (core): `cases<T extends object>(rows: readonly T[]): T[]`; `named<T extends object>(id: string, row: T): T` (ID under `Symbol.for('given-js.case-id')`); `customIdOf(row: object): string | null`; `claimRows(at: CallSite | null, check: ScenarioCallCheck): { rowKeys: string[] | null; scenarioId: string }` (registers the rows under a fresh scenario ID in `globalThis[Symbol.for('given-js.rows')]`); `rowsFor(scenarioId: string): readonly object[] | undefined`; `takeUnclaimedRows(): Error | null`. Array rows, or rows whose keys differ from the first row's, throw `cases(…): rows are objects with the same keys`.
- Produces (vitest): `interface ScenarioOptions { tags?: string[]; groupCases?: boolean }` (stories and pins are the spec's Phase 4); `scenario(options?: ScenarioOptions): TestOptions`, putting `ScenarioMeta` under `meta.given`. Misuse, at collection, with the spec's wording: no `cases(…)` around a `test.for`/`test.each`'s rows → `<file>:<line>: wrap the rows of this test.for(…) in cases(…), so Given.js knows each case's row.`; pending rows at a plain test's `scenario(…)` → `cases(…) belongs inside the parentheses of the test.for(…) or test.each(…) whose scenario(…) takes its rows`; rows never claimed → `these cases(…) rows were never taken by a scenario(…)`.
- `title` in `ScenarioMeta` is `readScenarioCall`'s; `source` is the `scenario(…)` call's site relative to the project root, resolved in the reporter (store the absolute site here, `relpath` absolute until Task 8 relativizes it).

- [ ] **Step 1: Failing tests** (port `spike/test-for-row/cases/*.test.ts` as fixtures run through `startVitest` from `vitest/node` with the Given.js runner, or unit-test `claimRows` directly with fake call sites): `named('a-euro-short', row)` keeps `row`'s own keys and `customIdOf` returns the ID; `scenario({ tags: ['checkout'] })` returns `{ meta: { given: { tags: ['checkout'], groupCases: true, … } } }`; the three misuse messages.
- [ ] **Step 2–4:** FAIL, implement (port `spike/test-for-row/adapter.ts`), PASS.
- [ ] **Step 5: Commit** `scenario(…) as a Vitest test option, and cases(…) and named(…) for test.for rows`

### Task 7: The runner

**Files:**

- Create: `packages/vitest/src/runner.ts`, `packages/vitest/test/runner.test.ts`, fixtures `packages/vitest/test/fixtures/outcomes/*.test.ts`

**Interfaces:**

- Consumes: `startTest`, `finishTest`, `rowsFor`, `customIdOf`, `takeUnclaimedRows`.
- Produces: default export `class GivenRunner`, extending `(await import(pathToFileURL(process.env.GIVEN_BASE_RUNNER)))`'s default when that variable is set, else Vitest's `TestRunner`. Writes `task.meta.givenResult = { recorded: CapturedCase | null, bodyStarted: boolean, errorsBeforeTeardown: number, errorsInTeardown: number, row: { values, customId, index } | null }` in `onAfterRetryTask`. The row's index is the task's position among the suite's tasks with the same `scenarioId`. Hooks overridden, calling the base's where it defines them: `onBeforeRunTask`, `onBeforeTryTask`, `runTask`, `onTaskFinished`, `onAfterRetryTask`, `onAfterRunFiles` (throws `takeUnclaimedRows()`'s error into the file's errors).
- Port `spike/runner/runner.ts` without the shared-step parts and their concurrent-block check (the spec's Phase 5).

- [ ] **Step 1: Failing tests**: run the outcome fixtures (port `spike/runner/cases/hooks.test.ts` and `soft.test.ts`) through `startVitest('test', [], { config: false, runner: <runner path>, include: [...], reporters: [] })`, read `testModule.children` and assert `meta().givenResult` per test: a passing body `bodyStarted: true`; a throwing `beforeEach` `bodyStarted: false`; a failing `afterEach` after a passing body `errorsBeforeTeardown: 0, errorsInTeardown: 1`; a retried test's meta is the last attempt's; a `test.for` case's `row.index` is its position; the base runner from `GIVEN_BASE_RUNNER` (port `spike/runner/base-runner.ts`) still sees its hooks called.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `vitest: a runner that records each attempt and tells hook errors from the body's`

### Task 8: Building the report

**Files:**

- Create: `packages/core/src/report/errors.ts`, `report/identity.ts`, `report/slugs.ts`, `report/build.ts`, and tests `packages/core/test/report-*.test.ts`

**Interfaces:**

- Consumes: `ScenarioResult`, `BuildContext` (Shared types), schema types.
- Produces: `buildReport(results: ScenarioResult[], context: BuildContext): { report: Report; warnings: string[] }`; `toErrorInfo(error: RunnerError, further: RunnerError[], root: string): ErrorInfo`; `uniqueSlugs<K>(parts: Map<K, SlugParts>): Map<K, string>` with `SlugParts { name; tail; parents: string[]; fallback }`.
- Values (spec, Identities, suites and slugs; Tracebacks; Outcomes):
  - `id` = `relpath > describe… > title-as-declared` (formatted title when `meta.title` is null); duplicates get ` (2)` on the later title with a warning.
  - Per-case scenario (every `test.for` case in part 1): `case_identity.id` = custom ID, else row values printed and joined with `, ` (duplicates `2, true (2)`); `node_id` = `relpath > describe… > formatted title [case id]`. `narration` is the formatted title.
  - `suite` = directory segments, file name, describe titles.
  - Slug parts: name = file name without `.test`/`.spec` and extension, `/`, title folded (lowercase, runs of non-letter-non-digit characters of any script → `-`, trimmed); tail `[case id]` for a per-case scenario; parents = directories; fallback = identity. `uniqueSlugs` ports `report/slugs.py` exactly.
  - Steps: `narration.text` = parts joined (values by `rendered`); `parts: []` when `holes` is false, else literal and value parts (`{ value }`, `{ rendered }`); `children`, `attachments` (`content_type` from `contentType`), `pins: null`, `fixture_name: null`.
  - Errors: `message` = the error's message; `error_tail` = `Name: message` then `\n` and the diff when there is one; frames from `frames` with `path` relative to root (POSIX; outside root keeps the absolute POSIX path), `code` = that source line read from disk (`''` when unreadable), `is_internal` for `node_modules`, `node:` and `@given-js`; causes from `cause`, root first, connector `The error above caused the one below.`; `further` = the rest, each with empty `further`.
  - Scenarios ordered by first discovery (input order), `status`, `reason`, `duration_ms` rounded.
- [ ] **Step 1: Failing tests**: a plain scenario's every field for a hand-built `ScenarioResult`; the duplicate-title suffix and warning; per-case case IDs including `named` and the `(2)` suffix; slug folding keeps `Paying für Kaffee` as `paying-für-kaffee` and Japanese titles' letters; the slug escalation cases from `../pytest-given/tests/unit/report/test_slugs.py`, ported; an error with a cause and a diff; every built report passes `validateReport`.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `core: build report scenarios with identities, unique slugs, steps and errors`

### Task 9: Reporter, metadata, plugin and writing

**Files:**

- Create: `packages/core/src/report/metadata.ts`, `report/write.ts`, `packages/vitest/src/reporter.ts`, `packages/vitest/src/plugin.ts`, tests `packages/vitest/test/plugin.test.ts`, `packages/core/test/report-metadata.test.ts`

**Interfaces:**

- Produces: `given(options?: { output?: string; formats?: ('html' | 'md')[]; title?: string; reportUrl?: string; locale?: string }): Plugin` from `@given-js/vitest/plugin`. Its `config` hook sets `test.runner` to the package's runner (remembering a configured one in `process.env.GIVEN_BASE_RUNNER`), and adds `GivenReporter` to `test.reporters` (keeping the configured ones, `default` when none). `writeReport(report: Report, dir: string): string` (creates the directory, writes `report.json` with two-space indent and a final newline). `collectMetadata(root: string, versions: { vitest: string; recorder: string }): Pick<BuildContext, 'tools' | 'commitSha' | 'project'>`.
- Values: tools in order `language` (`TypeScript` with the installed `typescript` package's version when any test file is `.ts`/`.tsx`/`.mts`/`.cts`; `JavaScript` with `ES2023` when any is `.js`/`.mjs`/`.cjs`, in first-met order), `runtime` `Node.js` `process.versions.node`, `runner` `vitest` version, `recorder` `@given-js/vitest` version. `commit_sha`: `GITHUB_SHA`, `CI_COMMIT_SHA`, `BUILDKITE_COMMIT`, then `git rev-parse HEAD`, else `null`. `project`: root `package.json` `name`, else the root directory's name. Output from `options.output`, else `GIVEN_OUTPUT`; none → nothing written.
- `GivenReporter.onTestRunEnd(testModules)`: walks every `TestCase` whose `meta().given` holds a `scenarioId`, maps its result and `meta().givenResult` to `ScenarioResult` (status rules: port `spike/runner/reporter.ts`'s derivation; `skipped` with `note` or `todo`; `xfailed` from `options.fails`), builds and writes.

- [ ] **Step 1: Failing tests**: the plugin keeps a configured runner in `GIVEN_BASE_RUNNER` and the configured reporters; `collectMetadata` with `GITHUB_SHA=abc` gives `commitSha: 'abc'`; no output option and no `GIVEN_OUTPUT` writes nothing; an `output` directory that does not exist is created.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `vitest: the reporter writes report.json, and the plugin installs runner and reporter`

### Task 10: The examples, end to end

**Files:**

- Create: `examples/coffeeshop/coffeeshop.test.ts`, `examples/coffeeshop/vitest.config.ts`, `examples/coffeeshop/report.json`, `examples/coffeeshop-js/coffeeshop.test.js`, `examples/coffeeshop-js/vitest.config.js`, `examples/coffeeshop-js/report.json`, `packages/vitest/test/e2e.test.ts`
- Modify: root `vitest.config.ts` (exclude `examples/`), `tsconfig.json` (include `examples`), `eslint.config.js` if the examples need `allowTaggedTemplates`, `README.md` (usage)

**Interfaces:**

- Consumes: everything above.
- The coffee shop port of `../pytest-given/examples/coffeeshop/test_coffeeshop.py`: the same scenarios and titles, adapted to TypeScript shapes. Fixture `given`s become `beforeEach` steps. Nested steps become `When.helper` calls. `when_then` becomes ``When`…`.Then`…``. `pytest.mark.skip` becomes `test.skip`, xfail becomes `test.fails`. `group_parametrized=False` becomes `groupCases: false`. The intentionally failing scenario stays. The JS example is the same file without types. Scenarios that need part 2 (grouped tables, title tokens) stay in the file and report per case until part 2 lands.
- `e2e.test.ts` runs `node <vitest CLI> run --config examples/<name>/vitest.config.ts` with `GIVEN_OUTPUT` set to a temporary directory and compares the written JSON with the committed `report.json`, after replacing `metadata.timestamp`, `metadata.commit_sha`, every `duration_ms` and every tool `version` with fixed placeholders, and validates it with `validateReport`. `UPDATE_GOLDEN=1` rewrites the committed file.

- [ ] **Step 1: Write the examples and the e2e test**; generate the golden files with `UPDATE_GOLDEN=1` and read them field by field against the spec.
- [ ] **Step 2: Run** `pnpm test`. Expected: PASS, both reports schema-valid.
- [ ] **Step 3: Contract check (manual, local):** `uvx --from ../pytest-given pytest-given report examples/coffeeshop/report.json --format md` renders without error. Record the outcome in the commit body.
- [ ] **Step 4: Commit** `examples: the coffee shop in TypeScript and plain JavaScript, with golden reports`

---

Part 2 (its own plan, after this lands): grouping into parameter tables with the five rejected
forms, Vitest title placeholders and braces tokens, the rendering command for `formats`, term refs
through a hand-written `Pg` module resolved against a Markdown glossary, and the golden reports
read by `pytest-given report`.
