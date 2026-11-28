# Vitest MVP, part 2a: grouping into parameter tables — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `test.for(cases(rows))` scenario reports as one scenario with a parameter table, its
declared title's `$name` and `{name:a|b}` tokens as placeholders, under pytest-given's grouping
rules; `formats` renders the report through `pytest-given report`.

**Architecture:** A new `packages/core/src/grouping/` ports pytest-given's `grouping/` package
(`group.py`, `context.py`, `columns.py`, `templatize.py`, `attachments.py`, `checks.py`) onto
Given.js's captured model. `buildReport` groups each scenario ID's cases before it builds
scenarios. Term refs and their rule are part 2b.

**Tech Stack:** as part 1.

**Spec:** `docs/specs/proposed/2026-11-22-typescript-integration-design.md` (Parameterized
scenarios, Grouping, Running it). Authority for every rule: pytest-given's
`src/pytest_given/grouping/` on `multi-language-support`, and
`docs/specs/2026-08-14-parametrized-case-columns-design.md`.

## Global Constraints

As part 1's plan, plus: pytest-given is the authority on grouping. Where its code and the
TypeScript spec disagree (it has eight rules, the spec names five), port pytest-given's and say
the TypeScript fix in the message (`scenario({ groupCases: false })`, a tagged template, a local).

## Review Focus

1. **A `test.for` whose cases all fail or skip**: no comparable case; the grouped scenario keeps the first case that recorded steps, cells stay, no rule fires. → Task 2 test `no case passed`.
2. **A row value that is an object or a Date**: its cell is the printed text, never `[object Object]`. → Task 2 test `cells print objects with the value printer`.
3. **A varying hole whose source could not be read**: the refusal names the unread call site and reason. → Task 3 test `an unread varying hole names its call site`.
4. **A title token naming no row key** (`'Paying $cents'`): fails the run naming the token. → Task 4 test.
5. **Two columns with one name** (a derived `price` in two steps): distinct ids and `price #2`. → Task 2 test.

---

## File structure

```
packages/core/src/grouping/
  group.ts        groupScenarios(results, …): (ScenarioResult | GroupedScenario)[] — entry
  context.ts      Group: cases, baseline, comparable, indexed trees (StepPath → step)
  columns.ts      ColumnBuilder: column ids, unique names, cells, table, narrated order
  templatize.ts   the baseline walk over steps and the title
  attachments.ts  label-keyed attachment promotion
  checks.ts       the rejected forms, each a GroupingError with the TypeScript fix
  title.ts        parseTitle: `$name`, `{name:a|b}`, `{{`, `}}` → title parts
packages/core/src/report/render.ts  renderFormats(jsonPath, formats, command)
```

## Shared types

```ts
// grouping/group.ts
export class GroupingError extends Error {} // fails the run; the reporter writes no report
export interface GroupedCase {
  result: ScenarioResult;
  caseId: string;
  nodeId: string;
}
export interface GroupedScenario {
  kind: 'grouped';
  anchor: ScenarioResult; // the first case: id, source, tags, order
  title: Narration; // templatized declared title (report types)
  steps: Step[]; // templatized baseline tree (report types)
  table: ParameterTable;
  status: Status;
  durationMs: number;
}
```

`buildReport` calls `groupScenarios` after computing declared titles and case IDs, so grouping
sees each case's `caseId` and `nodeId`. A scenario ID's cases group when every case has a `row`,
`meta.groupCases` is true and `meta.title` is not null; a `test.for` whose title could not be read
reports per case with the warning `Given.js: the title of <id> could not be read, so its cases
report one scenario each.`

---

### Task 1: Title tokens

**Files:** Create `packages/core/src/grouping/title.ts`, `packages/core/test/grouping-title.test.ts`

**Interfaces:** Produces `type TitlePart = { kind: 'literal'; value: string } | { kind: 'slot'; name: string; phrases: Phrases | null }`; `parseTitle(title: string, rowKeys: string[]): TitlePart[]` (throws `GroupingError`).

- [ ] **Step 1: Failing tests**: `'Paying $euros €'` with keys `['euros']` → literal `Paying `, slot `euros`, literal ` €`; `'Brew $cupSize ml'` → slot `cupSize`; `'the coffee {served:is served|is refused}'` → slot `served` with phrases; `'{{literal}} braces'` → one literal `{literal} braces`; `'Paying $cents'` with `['euros']` throws `Given.js: $cents in the title "Paying $cents" names no row key (euros).`; a phrase whose two phrases are equal throws `words true and false the same`; `'$euros.amount'` reads slot `euros` then literal `.amount` (Vitest's own property access is out of scope).
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `core: read a declared title's $name and {name:a|b} tokens`

### Task 2: Columns, cells and the baseline walk

**Files:** Create `grouping/context.ts`, `grouping/columns.ts`, `grouping/templatize.ts`, `grouping/attachments.ts`, `grouping/group.ts`; `packages/core/test/grouping.test.ts`. Modify `report/build.ts`.

**Interfaces:**

- Consumes: `ScenarioResult`, `CapturedStep`, `parseTitle`.
- Produces: `groupScenarios(results: ScenarioResult[], ids: { caseIds: (string | null)[]; nodeIds: (string | null)[] }, warnings: string[]): (ScenarioResult | GroupedScenario)[]`, in first-case order.
- Rules to port, by pytest-given's file: baseline = first passed case, else the first with steps, else the first (`context._baseline`); comparable = passed cases; param columns first, one per row key, id = name, cells = the row's printed cells for every case (a Boolean stays one); a value hole whose `expression` names a row key becomes a placeholder on that column when every comparable case's `rowRendered` equals that case's cell text, else a `derived` column of its own (`_templatize_param_value`); a param column whose bound slots all render through one formatter (every bound slot's `rowRendered` agrees per case, and differs from the plain cell) takes those renderings as its cells (`param_cell_formats`); another value hole stays inline when every comparable case rendered it the same, else becomes a `derived` column named for its expression, its cells each case's `rendered`, or the Boolean behind a phrase (`rendered === phrases.true`), phrase slots sharing one column per name and cells (`shared_derived`); attachments pair by label and occurrence, a varying one becomes an `attachment` column with an `AttachmentRef` badge, extra occurrences get columns without a badge; column names unique as `name #2`; columns ordered as a reader meets them (title, then steps depth-first with their attachments), an unnarrated column right behind the one emitted before it; placeholder token text `{name}`, or `{true / false}` for phrases; step `text` rebuilt from parts; status rolled up (failed, error, xfailed, passed; skipped when all are); duration summed; each case row: `id`, `node_id`, values, status, error, `custom_id`, reason.
- `buildReport` emits a `GroupedScenario` as a report scenario with `case_identity: null`, `error: null`, `reason: null`, `parameters` set, slug from the declared title without a tail.

- [ ] **Step 1: Failing tests** (hand-built `ScenarioResult`s): two passed cases `{ euros: '1', served: false }`, `{ euros: '2', served: true }` narrating ``When`I pay ${euros} €` `` and ``Then`the coffee ${served ? … : …}` `` group into one scenario whose steps read `I pay {euros} €` and `the coffee {is served / is refused}`, columns `euros`, `served` (param), cells `['1', false]` and `['2', true]`, title `Paying {euros}` from `'Paying $euros'`; a derived local `price` varying across cases becomes column `derived:0` named `price`; `price` derived in two steps with different values gives `price` and `price #2`; a varying attachment becomes `attachment:0` with an `AttachmentRef`, a byte-identical one stays inline; one case attaching a label twice gives a second attachment column with a `null` baseline cell; `no case passed`: a failed and a skipped case give the failed case's steps and status `failed`; `cells print objects with the value printer`: a row `{ when: Date }` cell is the ISO string (the runner already prints; assert the cell passes through); the grouped scenario validates against the schema.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `core: group a test.for's cases into one scenario with a parameter table`

### Task 3: The rejected forms

**Files:** Create `grouping/checks.ts`; `packages/core/test/grouping-checks.test.ts`

**Interfaces:** Produces the checks `templatize`/`group` call; each throws `GroupingError` whose message ends with ` (<relpath>:<line>)` of the `scenario(…)` call.

- [ ] **Step 1: Failing tests**, one per rule, with the TypeScript fix in each message:
  - rule 1: a plain-string step whose text varies → `…records no holes — a plain string bakes case [1]'s values. Use a tagged template: When\`…\`, or scenario({ groupCases: false })…`;
  - rule 2: a varying hole whose expression is not a bare name (`order.total`) → `…bind it to a local and narrate that: const value = order.total; When\`… ${value} …\``;
  - rule 3: a hole naming a row key whose `rendered` differs from its `rowRendered` → `…matches a row key but narrates a value that row does not hold (case [2] narrates '4')…`;
  - rule 5: a label attached in one case only → `attachment label 'vanilla log' … Use a constant label…`;
  - rule 6: a passed case with another step structure, other wording, or another expression → `case [2] of '<id>' narrates a different step structure than case [1] … scenario({ groupCases: false })`;
  - rule 8: two cases with one case ID cannot arise (IDs get ` (n)`); no test;
  - `an unread varying hole names its call site`: a varying hole with `expression: null` and the case's `unread` reason → `…its source could not be read (<reason>)…`;
  - none fires when the text is constant across cases.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `core: refuse the authoring forms a grouped scenario would misreport`

### Task 4: Grouping in the reporter, and the examples

**Files:** Modify `packages/vitest/src/reporter.ts` (a `GroupingError` fails the run: no report, the message through `vitest.logger.error`, `process.exitCode = 1`), `packages/vitest/test/reporter.test.ts`, the golden `examples/*/report.json`.

- [ ] **Step 1: Failing test**: a fixture with a rule-2 violation writes no report and sets `process.exitCode` to 1 (restore it after); the outcomes fixture's `Paying $euros` now reports one grouped scenario with two rows.
- [ ] **Step 2–4:** FAIL, implement, PASS; regenerate the goldens with `UPDATE_GOLDEN=1` and read the diff: only `test.for` scenarios change.
- [ ] **Step 5: Commit** `vitest: report test.for scenarios grouped, and fail the run on a rejected form`

### Task 5: Rendering formats

**Files:** Create `packages/core/src/report/render.ts`, `packages/core/test/report-render.test.ts`; modify the plugin options and reporter.

**Interfaces:** `renderFormats(json: string, formats: ('html' | 'md')[], command: string[]): { warnings: string[] }` runs `[...command, json, '--format', f, '-o', <dir>/report.<f>]` per format; command from `GIVEN_REPORT_COMMAND` (split on spaces), default `['uvx', 'pytest-given', 'report']` (unpinned until a pytest-given release reads v1; pin it then). A missing executable or a non-zero exit is a warning carrying the manual command, never a failure. `formats` from the option, else `GIVEN_FORMATS` (comma-separated).

- [ ] **Step 1: Failing tests**: with a command of `[process.execPath, <fixture script that writes its -o argument>]`, `md` produces `report.md`; a missing executable gives a warning containing `pytest-given report` and the JSON path.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `formats renders the report through pytest-given report`
