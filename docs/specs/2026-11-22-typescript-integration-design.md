# TypeScript Integration — Design Spec

## Goal

Let TypeScript and JavaScript test suites narrate scenarios the way pytest-given suites do:
given/when/then steps inline in ordinary test bodies, step text with typed values and term refs,
parameterized tests merged into one scenario with a parameter table, and a glossary. Stories,
pins and kind inference follow in [a spec of their own](proposed/2026-12-04-typescript-stories-design.md).

The TypeScript side is a recorder of its own, in its own repository. It builds the report itself,
including grouping, the glossary and slugs, and writes the report JSON that the
[language-neutral report schema](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md) defines. That
JSON is the whole interface to pytest-given ([Other languages](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#other-languages)):
`pytest-given report` renders it as HTML or Markdown, and `delta`, `citations` and `coverage` read
it as they read a pytest report.

## Intent

JavaScript's BDD tools are Gherkin (cucumber-js, jest-cucumber), the screenplay pattern
(Serenity/JS), and step reporters that wrap code in named steps (Allure's `allure.step`,
Playwright's `test.step`). None narrates a test body with typed values, and none carries a
glossary, stories, parameter tables, citations or a delta.

The .NET and JVM designs each found a compiler feature to get a substitution's source text:
`CallerArgumentExpression` in C#, a placeholder name or a compiler plugin on the JVM. JavaScript
has the closest counterpart of Python's t-strings, tagged templates, but a tag receives a substitution's
value without its source text, and the runners load TypeScript through four different transform
pipelines. This design reads the source text at run time instead, from the call site, the way
Jest's and Vitest's inline snapshots find the call they rewrite.

Checking the report schema against JavaScript's runners found four gaps, which the schema spec
closed before this design (see [What this asked of the schema](#what-this-asked-of-the-schema)).

## Goals, non-goals, anti-goals

**Goals**

- **Removing Given.js from a test is deleting lines.** A step is a statement of its own, a scenario
  is an option on the runner's own `test`, and a test's logic never depends on Given.js: no value
  flows through it, and it adds no scope, callback or control flow. A helper narrated through
  `When.helper` unwraps to the function it wraps.
- A TypeScript authoring surface that feels native: the runner's own `test` and `test.for` with a
  `scenario(…)` option, step markers written as tagged templates, generated glossary handles the
  type checker checks.
- Vitest 5 as the first runner, through one adapter package, with Core free of any
  runner so later adapters plug in beside it.
- Plain JavaScript test files work the same, without type checks, held by an example suite of
  their own.
- Parameterized scenarios (Vitest's `test.for` with object rows) merged into one scenario with a
  parameter table, under the rules pytest-given applies.
- A valid v1 report JSON from a run with no Python installed.

**Non-goals**

- Playwright Test. Its projects, parameterized loops, `test.step` and blob reports need design of
  their own, which [Playwright Test](2026-11-27-typescript-playwright-design.md) holds.
- Jest. It needs staging files to carry results from its workers to its reporter, cannot merge
  sharded runs, and loads TypeScript through ts-jest or SWC, two more pipelines for source reading.
  A later adapter.
- Vitest's browser mode, Bun's and Deno's test runners, `node:test` and Mocha. Browser mode runs
  tests in a browser, where source reading cannot read the test file. The others are later
  adapters.
- Image attachments. They wait for pytest-given's, and
  [Image Attachments](2026-12-10-typescript-image-attachments-design.md) holds them for
  later.
- Concurrent scenarios within one worker (`test.concurrent`, `describe.concurrent`), and step
  lines in concurrent branches of one test. See
  [Finding the current test](#finding-the-current-test).
- Steps nested inside steps of a test body. A helper nests its steps through `When.helper`
  (see [Helpers](#helpers)).
- Gherkin feature files.
- Node.js below 22.
- The narration lint, its runtime rules and an ESLint plugin alike. The
  [narration lint](2026-11-27-typescript-lint-design.md) and the
  [ESLint plugin](proposed/2026-11-27-typescript-eslint-plugin-design.md) have designs of their own.

**Anti-goals**

- Re-implementing the HTML and Markdown renderers, the delta, citations or coverage in TypeScript.
  They read report JSON, so `pytest-given` serves every recorder.
- A runtime dependency on Python. Only rendering and the commands above need `pytest-given`.
- A required build step. A suite runs and reports under every runner's own TypeScript loading,
  with no Babel, SWC or Vite plugin of ours in the pipeline.
- Depending on the `typescript` package's compiler API (see [Risks](#risks)).
- A test shaped around Given.js: a value a step must return, a callback a step's code must move
  into, a runner function replaced by one of ours.

## Approaches

**The shape of a step.**

- **Steps as statement markers** (chosen). ``When`I pay ${euros} €`;`` opens a step, which lasts
  until the next step opens or the test, hook or helper ends. The step's code is the ordinary
  statements after it, so deleting the line removes the step and changes nothing else. A step in a
  test body cannot nest steps inside it, and its end is implicit.
- **Steps that take their code as a callback** (rejected). ``When`I pay ${euros} €`(() => …)``
  gives a step an explicit end and lets steps nest. But the callback is a function scope: a value a
  later step needs must be returned from it, `async` spreads to the step, and `return`, `break` and
  `continue` change meaning inside it. Removing Given.js would restructure the test.
- **`using` declarations** (rejected). `` using _ = When`…` `` is a statement too, but it holds the
  step to the end of the enclosing block, as C#'s `using` declaration does, and its
  `Symbol.dispose` cannot tell whether the block threw.

**Scenarios.**

- **An option on the runner's `test`** (chosen). `test('…', scenario({ … }), body)` puts the
  scenario's metadata in Vitest's own test options, so the test stays the runner's, its modifiers
  included, and deleting the argument removes the scenario.
- **A `scenario` function in place of `test`** (rejected). It mirrors `@scenario`, but every
  modifier needs a counterpart (`scenario.skip`, `scenario.fails`, …), and removing Given.js renames
  every call.

**A substitution's source text.**

- **Tagged templates, with substitution source read from the call site** (chosen). `` When`I pay ${euros} €` ``
  is ordinary JavaScript. At the call, the recorder reads the caller's frame from a stack trace,
  which the runner has already mapped to the original file, line and column, parses the tagged
  template there and takes each substitution's source text. It works under every runner, since each maps
  stack traces for its own error output, so later adapters inherit it
  ([spike 1](#spikes) confirmed it under Vitest, `node:test` and Playwright Test).
- **A transform plugin that passes substitution source text** (rejected as the primary mechanism). It needs
  a plugin per pipeline (Vite for Vitest, babel-jest, ts-jest and SWC for Jest), and Playwright
  Test and `node:test` load TypeScript with no plugin hook. A Vite plugin may later serve Vitest as
  a faster path that records the same expressions.
- **Naming substitutions in the value** (rejected). `` When`I pay ${{euros}} €` `` passes an object whose
  one key names the substitution and needs nothing at run time. Every named substitution gets double braces, and an
  object with one key becomes ambiguous with an object value.
- **A placeholder string with a values object** (held as the fallback). `When('I pay {euros} €',
  { euros })` names each substitution through the shorthand property, so it needs no source reading. Every
  name is written twice, and `order.total` needs an explicit `{ total: order.total }`. It is the
  way out if source reading fails ([spike 1](#spikes)).

**Elsewhere.**

- **Building on `test.step` or Allure** (rejected). Neither has phases, typed values or term refs,
  so a report built from them would hold only text.
- **Handing a capture to Python to build the report** (rejected). It would keep grouping and
  glossary resolution in one place, at the cost of Python on every run, a second versioned
  contract, and a grouping that has to bend to TypeScript's notion of cases and formatting through
  seams. The schema spec's [Other languages](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#other-languages)
  makes the report JSON the only contract.

## Across the integrations

| | .NET | JVM | TypeScript |
|---|---|---|---|
| First runner | xUnit.net v3 | JUnit Jupiter | Vitest |
| Scenario marker | `[Scenario]` beside `[Fact]` | `@Scenario` beside `@Test` | `scenario(…)` as an option of `test(…)` |
| Step text | interpolated string handler | template and arguments, Kotlin string templates | tagged template |
| A substitution's source text | `CallerArgumentExpression` | the placeholder's name, the Kotlin compiler plugin | read from the call site at run time |
| Step shapes | `using` block, delegate | try-with-resources, `run` | a statement marker, `When.helper` for helpers |
| Open steps | `AsyncLocal` | thread-local, `GivenContext` for coroutines | the current test's open step |
| Phrases | `{served:is served\|is refused}` | the same, `.phrase(…)` in Kotlin | `${served ? 'is served' : 'is refused'}` |
| Literal substitution | open question | open question | `${literal(x)}` |
| Outcomes | the platform's message bus | the platform listener | the runner's reporter |
| Glossary handles | source generator, PascalCase | build task, UPPER_SNAKE_CASE | generated module, term names as keys |
| Static lint | Roslyn analyzers | javac plugin | the type checker, an ESLint plugin later |
| `id` | fully qualified method name | `class#method` | file, `describe` titles and scenario title |

Two differences matter beyond spelling. A JavaScript test has no method name, so its title is
its identity: retitling a scenario renames it, and the delta's [rename log](https://github.com/nwilbert/pytest-given/blob/main/docs/site/delta-report.md)
matters more than on the other platforms. And a literal substitution costs nothing in JavaScript, since
a wrapper call is idiomatic there. The .NET and JVM specs list `Literal(x)` among their options,
and this design's choice speaks for it.

## Architecture

```
 Node.js test project                                       optional, needs Python
┌─────────────────────────────────────────────────────┐
│ @given-js/core    steps, the tag, source reading,   │
│                   recorder, grouping, glossary,     │      pytest-given report  → HTML / MD
│                   slugs, report writer, glossary    │─────▶ pytest-given delta
│                   generator                         │ JSON  pytest-given citations
│ @given-js/vitest  scenario, runner, reporter,       │       pytest-given coverage
│                   Vite plugin                       │
└─────────────────────────────────────────────────────┘
```

The packages live under the `@given-js` scope, and the project is Given.js. `@given-js/core`
depends on no test runner. `@given-js/vitest` depends on Core, has Vitest as a peer dependency, and
re-exports Core's authoring API, so a test file imports from one package. A later adapter follows
the same shape. All packages are ESM,
with TypeScript declarations.

The work splits as in the pytest plugin. Workers record steps. The reporter, in the main process,
gathers every case at the end of the run and builds the report: grouping, glossary resolution,
unique slugs, then the JSON.

## Authoring

### A first example

```ts
import { describe, beforeEach, expect, test } from 'vitest';
import { scenario, cases, named, Given, When, Then, attach } from '@given-js/vitest';
import { CoffeeMachine } from '../src/coffee';

describe('Coffee machine', () => {
  let machine: CoffeeMachine;

  beforeEach(() => {
    Given`a coffee machine with 10 coffees`;
    machine = new CoffeeMachine(10, 2);
  });

  test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
    When`I buy a coffee`;
    machine.buy();
    Then`the machine has 9 coffees left`;
    expect(machine.coffees).toBe(9);
    attach('Machine state', machine.state);
  });

  test.for(cases([
    named('a-euro-short', { euros: 1, served: false }),
    { euros: 2, served: true },
    { euros: 3, served: true },
  ]))('Paying for a coffee', scenario({ tags: ['pricing'] }), ({ euros, served }) => {
    When`I pay ${euros} €`;
    const paid = machine.pay(euros);
    Then`the coffee ${served ? 'is served' : 'is refused'}`;
    expect(paid).toBe(served);
  });
});
```

`Paying for a coffee` reports as one scenario with a parameter table of three rows, `euros` and
`served` as columns, and `a-euro-short` as a custom case ID. The `beforeEach` step leads every
scenario of the block.

Removing Given.js from this file deletes the import, the step lines, the `attach` line and the two
`scenario(…)` arguments, and unwraps `cases(…)` and `named(…)`. What is left is the same Vitest
suite, and it runs as it did.

### pytest-given to TypeScript, at a glance

| pytest-given | TypeScript |
|---|---|
| `@scenario('Title', tags=[…])` | `test('Title', scenario({ tags: […] }), () => …)` |
| `@scenario(..., group_parametrized=False)` | `test.for(cases(rows))('…', scenario({ groupCases: false }), …)` |
| `@scenario(Template('… {col} …'))` | `test.for(cases(rows))('… $col …', scenario(), …)`: Vitest's own title placeholders |
| `@pytest.mark.parametrize` + `pytest.param(…, id=…)` | `test.for(cases([named('id', { … }), { … }]))` |
| `with given(t'… {x} …'):` | ``Given`… ${x} …`;`` and then the step's statements |
| `when_then(w, t)` + `pytest.raises` | ``When`…`.Then`…`;`` and then `expect(() => …).toThrow()` |
| `attach(label, content)` | `attach(label, content)` |
| a fixture + `@given('label')` | a `Given` step in `beforeEach` or in a test fixture |
| `@when(Template('I insert {amount}'))` on a helper | `When.helper('I insert {amount}', (amount) => …)` |
| `g['Guest']`, `.l`, `.s`, `g['x']('other')` | `Pg.Guest`, `.l`, `.s`, `Pg.x('other')`, `Pg['Markdown glossary']` |
| `-m pytest_given` | Vitest selects by file. |

### Scenarios

`scenario(options?)` returns Vitest test options that mark a test as a scenario, so a scenario is
the runner's own `test` with one more argument:

```ts
test('Buying a coffee', scenario({ tags: ['checkout'] }), () => { … });
```

It puts the scenario's metadata in the options' `meta`, which Vitest copies onto the task it
creates, where the runner and the reporter read it. The body, fixtures, timeouts, the test
context and the modifiers are Vitest's own: `test.skip`, `test.only`, `test.todo`, and
`test.fails`, which records `xfailed` when the body fails. A body may call `ctx.skip(note)` as
usual. Other test options combine by spreading: `{ ...scenario({ tags: ['slow'] }), timeout:
10_000 }`. Only a test with `scenario(…)` is in the report, as only a test with `@scenario` is
under pytest.

Options: `tags` (`string[]`) and, on a `test.for` scenario, `groupCases` (`boolean`, default
`true`). The
report's tags are `scenario`'s, not Vitest's own `tags` option, which a suite keeps for its own
selection.

**The source location** of a scenario is the `scenario(…)` call, from the stack (see
[Source reading](#source-reading)). It sits in the `test` call's argument list, usually on the
same line.

**Titles use Vitest's placeholders**, so a title reads the same with and without Given.js: `$name`
names a row key of a `test.for` scenario, as Vitest formats it. pytest-given's other title tokens
are written in braces, which Vitest leaves alone: `{name:true phrase|false phrase}` words a
Boolean, `{@Term}`, `{@Term.l}`, `{@Term.s}` and `{@Term:other form}` are term refs, and `{{` and
`}}` are literal braces. Vitest's own output shows those tokens as written, and removing Given.js
leaves them in the title.

Vitest hands the reporter only the formatted title, so the recorder reads the title as declared
from the source at the `scenario(…)` call: the string literal, or the template literal without
substitutions, that the enclosing `test` or `test.for` call takes first. A `$name` naming no row key fails
the run, with the grouping refusals. A `test.for` scenario whose title cannot be read, because it
is neither of those or the source is unreadable, reports one per-case scenario per row, with a
warning. The type checker
does not see into a title, so the
[ESLint plugin](proposed/2026-11-27-typescript-eslint-plugin-design.md)'s rules check its
placeholders and term tokens before a run.

### Steps

`Given`, `When` and `Then` are tags, and a step is a statement of its own. It opens when its line
runs and stays open until the next step opens, or until the test, hook or helper that opened it
ends. The statements in between are the step's code:

```ts
Given`a printed receipt`;
const receipt = Receipt.of(order);
When`the total line is read back`;
const total = await reader.readTotal(receipt);
Then`it shows the 2.00 total`;
expect(total).toBe(2.0);
```

A step hands the test nothing it needs, so removing Given.js deletes the step's line and the test
runs as it did. Opening a step is synchronous, and an `await` between two steps stays in the step
open before it.

**A failure belongs to the test, not to a step.** An error that escapes the test stops it, so no
later step opens and the steps recorded show how far it got. The error goes on the scenario, or on
its case in a grouped scenario, and a soft assertion (`expect.soft`) that fails goes there too, as
a further error (see [Outcomes](#outcomes)). A step carries no status or error: pytest-given
dropped step-level failure from the report in 0.2.0, since failure lives on the scenario and its
cases, where both renderers read it.

**Code before the first step** belongs to no step, as code outside any `with` block does in
pytest-given. Code after the last step belongs to it.

**Steps do not nest** in a test body: each step closes the one before it. A helper that narrates
steps of its own below its caller's step does it through `When.helper` (see [Helpers](#helpers)).
Step lines in concurrent branches of one test (`Promise.all` over functions that open them)
close each other's steps, so such branches go unnarrated. Concurrent `When.helper` calls do not:
each is a step of its own (see [Recorders](#recorders)).

**They are capitalized** because a module that exports `then` turns its namespace object into a
thenable: `await import('@given-js/vitest')` and Vitest's `importOriginal` in a `vi.mock` factory
would call it. cucumber-js capitalizes them for the same reason, as do C# and Kotlin.

**A statement is the only shape** in a test body; [Approaches](#approaches) says why not a
callback or a `using` declaration.

**``When`…`.Then`…`;``** opens a `when` whose code is both the action and its check, the
TypeScript shape of `when_then`. When the `when` closes without an error, a sibling `then` with
the second text is recorded after it. If an error escapes, only the `when` is recorded, with the
error:

```ts
When`a customer tries to buy a coffee`.Then`the machine reports it is sold out`;
expect(() => machine.buy()).toThrow('sold out');
```

**`attach(label, content)`** attaches to the open step. A `string` is stored as text,
and anything else as `json` through `JSON.stringify`, except a `Uint8Array` or a `Buffer`, which
raises until [image attachments](2026-12-10-typescript-image-attachments-design.md) land. Called with no step open, `attach`
raises.

**Plain strings.** `When('I buy a coffee');` takes a string, exactly Python's plain string. A
template without substitutions needs no such call, as ``When`I buy a coffee`;`` holds no values either.

**Lint configuration.** typescript-eslint's `no-unused-expressions`, part of its `recommended`
configs, reports a tagged template standing as a statement of its own unless the rule's
`allowTaggedTemplates` option is on. A project that uses the rule turns that option on, which the
[ESLint plugin](proposed/2026-11-27-typescript-eslint-plugin-design.md)'s `recommended` config does
once it lands.
A plain-string step is a call, which the rule allows.

### Step text: tagged templates

A tag receives the template's literal parts (`strings`, with `strings.raw`) and the substitutions' values,
which map onto narration parts directly. What a tag does not receive is each substitution's source text,
which grouping matches against row keys. The recorder reads it from the call site (see
[Source reading](#source-reading)), so a substitution records:

- **`${euros}`**: a value with its rendering and `euros` as its expression. `${order.total}`
  records the expression `order.total`, which renders fine and cannot become a column, as in
  Python. A row is destructured in the body's parameter list, so its keys are bare names in the
  substitutions.
- **`${served ? 'is served' : 'is refused'}`**: a phrase. A conditional whose test is a bare name
  and whose branches are string literals records a value with the expression `served` and the
  part's `phrases`. Any other conditional is an ordinary value.
- **`${fmt(price, { minimumFractionDigits: 2 })}`** and **`${fmt(price, (p) => p.toFixed(2))}`**: a
  formatted value. `fmt` takes `Intl.NumberFormatOptions`, `Intl.DateTimeFormatOptions` or a
  function, and returns the text. Its expression is `price`, and the recorder keeps the formatter
  with the value, so grouping can render a row's value the way the substitution did.
- **`${literal(name)}`**: sets the placeholder's `literal`, for values whose exact characters
  matter, as Python's `!r` does.
- **`${Pg.Guest}`**, **`${Pg.Guest.l}`**, **`${Pg.Guest('guests')}`**: a term ref.

The expression and the formatter stay in the recorder. The report carries neither, as a pytest
report carries no expression.

**Values render with one printer**, not JavaScript's `String()`, so a report reads the same on
every machine and an object shows its contents rather than `[object Object]`. A string renders as
it is, a number, `bigint` or Boolean as `String()` writes it, `null` and `undefined` by name, a
`Date` as its ISO string, and anything else compactly through Node's `util.inspect` with colors
off. `fmt`'s `Intl` options use the locale `en-US` unless the adapter's `locale` option names
another.

**Markdown is read within each literal part alone**, as pytest-given reads it, so a span whose
markers sit on either side of a substitution (``When`I buy **${n}** coffees`;``) would render its markers
as written. A step line like that raises when it runs, a helper's text when the helper is defined,
and a scenario title fails the run, each naming the substitution and the span, as pytest-given refuses it.
A span within the text beside a substitution is fine.

**When the source cannot be read**, the substitutions record their values with no expression. The text
still reports. A substitution that varies between cases then fails grouping, and the refusal names the
unread call site and the reason (no source map, a bundled file, a template whose literal parts no
longer match).

### Source reading

At each step call and each `scenario` and `cases` call, the recorder captures one frame of the
caller's stack (`Error.captureStackTrace` with `Error.stackTraceLimit` at 1) and reads its file,
line and column from the `stack` text: a path or a `file://` URL, with a runner's query such as
Vitest's `?vitest=` dropped. That location is the scenario's `source`.

The text, not the structured frame, because the runner has already mapped it. Vitest's default
module runner evaluates transformed code and maps frames in Vite's own `Error.prepareStackTrace`,
which Node's `module.findSourceMap` and `util.getCallSites` never see, even with Node's source maps
switched on. Playwright Test does the same with its Babel transform. A structured frame there
holds the transformed position, which is off even for a plain `.js` file. Where Node strips types
itself (Vitest's `experimental.viteModuleRunner: false`, `node:test`), positions do not move and
the text agrees with the frame. Vitest reads its own task locations from the `stack` text too.

For a step, it then parses that file, finds the innermost tagged template containing the
position, and takes each substitution's source text and shape (bare name, conditional, `fmt`, `literal`).
It confirms the match by comparing the template's literal parts with the tag's `strings.raw`, so a
frame that a runner left unmapped is caught there. A mismatch drops the expressions, as an
unreadable file does. V8's columns count UTF-16 code units, as JavaScript parsers' offsets do, so
non-ASCII text before a step on its line needs no conversion. For a `scenario(…)` call, it takes
the title as declared from the enclosing `test` or `test.for` call (see [Scenarios](#scenarios)),
and checks the `cases(…)` there (see [Parameterized scenarios](#parameterized-scenarios)).

The cost is one parse per file and one lookup per call site. The engine hands a tag the same
`strings` object every time one call site runs, so the result is cached on it, and a step in a
loop or a 1,000-row `test.for` parses nothing after its first call. Spike 1 measured 2,360 tests
in 40 files, with 5,960 call sites, under Vitest on 16 cores: about 73 µs per call site summed over
the workers (32 µs for the mapped frame, 5 ms per file for reading and parsing it), and 5–8% more
wall clock. *Builder's call:* the parser (`oxc-parser` or `@babel/parser`), as long as it reads
TypeScript and JSX. The spike used `oxc-parser`.

### Parameterized scenarios

`test.for(rows)(title, options, body)` is Vitest's own: it registers one test per row and passes
the body the row first, then the test context. It keeps the row in a closure and hands it to the
body alone ([spike 4](#spikes)), so a scenario's rows go through `cases(…)`:

```ts
test.for(cases(rows))('Paying for a coffee', scenario(), ({ euros, served }) => { … });
```

`cases(rows)` returns its rows unchanged and hands them to the `scenario(…)` call that JavaScript
evaluates next. `scenario(…)` puts a scenario ID, a string, in the test options' `meta`, so every
case of one `test.for` carries it, and a case's row is the one at its position among the tests
carrying that ID, since Vitest registers them in row order. `test.each` passes an object row the
same way and is treated the same. Removing Given.js unwraps `cases(…)`, as it does `named(…)`.

The alternatives were worse. `scenario.for`, a function of ours with `test.for`'s signature, would
need a counterpart for every modifier, could not see the fixtures of a suite's own
`test.extend(…)`, and renames on removal. Wrapping Vitest's `test.for`, `test.each` and `extend`
from the adapter keeps test files untouched but relies on Vitest internals. A Vitest API that
hands a case's row to the adapter would make `cases(…)` a no-op that authors can delete (see
[Open questions](#open-questions)).

A forgotten or misplaced `cases(…)` fails, naming its line. `scenario(…)` reads its own call
site, and throws while Vitest collects the file when the enclosing `test.for(…)` or
`test.each(…)` has no `cases(…)` call as its argument, or when rows from a `cases(…)` elsewhere are
pending at a plain test's `scenario(…)`. Rows that no `scenario(…)` takes fail the file once it is
collected. Where the source cannot be read, several cases sharing one scenario ID without rows
fail each case. A single-row `test.for` without `cases(…)` in an unreadable file is the one miss,
and reports as a plain scenario.

- **Rows are objects.** Their keys are the columns, in the first row's key order, and every row has
  the same keys. Rows with other keys fail the run. Array rows have no names to make columns
  from, so a scenario with array rows fails the run too.
- **Case IDs** are the row's values printed with the value printer and joined with `, `: `2, true`.
  `named('a-euro-short', row)` gives a custom ID and sets `custom_id`. It returns the row itself,
  with the ID under a symbol key, so the body destructures the row's own keys and removing
  Given.js unwraps the call. Duplicates get numeric suffixes (`2, true (2)`), since the schema
  requires case IDs unique within a table.
- **Parameter cells** are each value printed as a string, a Boolean as a JSON Boolean.

### Grouping

The reporter groups each `test.for` scenario's cases into one scenario with a parameter table, by the
rules of [Per-case columns](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md), which stay the
authority for every recorder: the grouped step tree shows only what every case shares, and
anything that varies becomes a column.

- A varying substitution whose expression names a row key becomes a placeholder for that key's `param`
  column.
- A varying substitution whose expression is another bare name becomes a `derived` column named for it.
- An attachment whose content varies under one label becomes an `attachment` column, its badge
  staying on its step.
- A term ref bound to a row key becomes a column of term refs.

The five [rejected authoring forms](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md#rejected-authoring-forms)
fail the run, each with its TypeScript fix:

1. Step text that varies but records no substitutions: a plain string built at run time. *Use a tagged
   template.*
2. A varying substitution whose expression is not a bare name, or is unknown because the source could not
   be read. *Bind it to a `const` and narrate that*, or the unread call site and its reason.
3. A substitution whose expression names a row key but whose value does not render as that key's value
   does, because the body rebound the name. The recorder renders the row's value with the substitution's
   own formatter and compares the text. *Rename the local.*
4. A term ref that varies between cases without naming a row key. *Split the term ref from the
   value.*
5. A step whose set of attachment labels differs between cases.

Cases are compared as in Python: rules 1, 2, 4 and 5 only across passed cases whose step structure
matches the first passed case's, rule 3 on every passed case. `scenario({ groupCases: false })`, or a
refusal the author would rather not fix, gives one per-case scenario per row instead, with the
case ID and node ID in `case_identity`.

A refusal writes no report and fails the run, as it does under pytest: the reporter prints the
message and sets a failing exit code. A report known to be false is never written. The reporter
builds the report whether or not an output is configured, as pytest-given does, so a refusal fails a
run that writes nothing too.

*Builder's call:* how Core lays out the comparison. Its tests follow the per-case columns spec's
[Verification](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md#verification) case by case.

### Setup as `given` steps

- **Per-test setup** (`beforeEach`, test-scoped fixtures of Vitest's `test.extend`) runs while the
  test is current, so `Given` steps record directly. A step there lasts until the next one or the
  end of the hook or fixture setup. Only `given` steps are allowed in a `beforeEach` hook, by a
  runtime check. Vitest sets fixtures up inside the test function it calls, so nothing tells a
  fixture's steps from the body's, and they go unchecked.
- **Shared setup** (`beforeAll`) runs outside any test. A `Given` step during a `beforeAll` hook is
  recorded once and leads every scenario of that hook's `describe` block that runs after it, as a
  cached pytest fixture's step does. The runner keeps a stack of the running blocks, and the hook's
  block is the innermost ([spike 3](#spikes)). Concurrent blocks (`describe.concurrent`) run their
  hooks at once. The runner sees a block start while its parent is not the innermost running one,
  and a step in such a block's `beforeAll` records nothing and warns once. A scenario that starts
  while a block's `beforeAll` hooks run, or runs while a block starts, fails as overlapping
  scenarios do.
- **`aroundEach` hooks** run before a test's attempt starts and after it ends, so a step there
  records nothing and warns once.
- **File-scoped and worker-scoped fixtures** are set up inside the first test that uses them, and
  nothing tells their code from that test's, so their steps land in that test alone. Shared setup
  that narrates belongs in `beforeAll`.

The order in a scenario is shared steps (outermost block first), then `beforeEach` steps and
fixture steps in the order the runner runs them, then the body. A step in `afterEach`, `afterAll`
or a fixture's teardown raises, as a step after a fixture's `yield` does. A step in `afterAll`
raises even when a failed `beforeAll` hook kept every test of the block from running.

### Helpers

A helper narrates itself in one of two ways. A step written in its body is a statement like any
other, its substitutions naming the helper's parameters. It follows the caller's step as a sibling and
stays open after the helper returns, until the caller's next step:

```ts
function insertCoins(amount: number) {
  When`I insert ${amount} coins`;
  machine.insert(amount);
}
```

`When.helper(text, fn)`, and `Given.helper` and `Then.helper` likewise, wraps the function
instead, as pytest-given's step decorator on a helper does. Each call is a step that closes when
the call returns or its promise settles, and the step open before the call is open again after it:

```ts
const insertCoins = When.helper('I insert {amount} coins', (amount: number) => {
  machine.insert(amount);
});
```

- **The text** is template-shaped, as pytest-given's `Template` on a helper is: `{amount}` names a
  parameter of `fn`, and the title tokens for phrases and term refs apply. The recorder reads the
  parameter names from the function's own text (`Function.prototype.toString`), parsed with the
  parser source reading uses: a runner's transform keeps the names but not the text, and Babel,
  under Playwright, drops the parentheses of a lone arrow parameter (`amount => …`). A placeholder
  naming no parameter, or a destructured parameter, raises when the helper is defined.
- **Nesting.** Called while a step of the same phase is open, the helper's step nests inside it,
  and steps opened during the call nest inside the helper's step. Called while a step of another
  phase is open, the helper's step closes that one and follows it as a sibling, since in a test
  body everything after a step's line is inside the step. A step of another phase opened during
  the call raises, as in Python.
- **Removing Given.js** unwraps `When.helper(…, fn)` to `fn`.

## Glossary

**A Markdown glossary is the default, and Core generates a typed module from it.**

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { given } from '@given-js/vitest/plugin';

export default defineConfig({
  plugins: [
    given({
      glossary: { file: 'GLOSSARY.md', handle: 'Pg', format: 'table', termColumn: 'Term',
                  kindColumn: 'Kind', avoidColumn: 'Avoid', generate: 'tests/pg.generated.ts' },
    }),
  ],
});
```

The options are the ones `TableGlossary` and `ParagraphGlossary` take, plus `generate`, the module
to write, and `handle`, the name it exports (`Pg` by default). `generate` is named for its
direction: Given.js writes that module, where a code glossary's `module` (below) is one it reads.
The Vite plugin writes the module when Vite or Vitest starts and again when the glossary changes,
and `npx given glossary` does it outside a test run (below). The module exports `Pg`, an object
whose keys are the term names as written:

```ts
export const Pg = {
  /** Person booking accommodation. */
  Guest: term('Guest'),
  /** A glossary held in a Markdown file. */
  'Markdown glossary': term('Markdown glossary'),
} as const;
```

So `Pg.Guest` and `Pg['Markdown glossary']` autocomplete, show the definition on hover, and a
misspelled term is a type error. Since no name is transformed, two terms cannot collide, which the
other platforms report as `GIVEN020`. A `generate` path ending in `.js` gets JavaScript with a
`.d.ts` beside it (`.mjs` a `.d.mts`), so an editor still autocompletes in a JavaScript project. Committing the module
lets `tsc` check a project without running the generator.

**`npx given glossary` writes the module outside a test run.** The plugin regenerates it only while
Vite or Vitest runs, so a glossary edited since the last run leaves `tsc` checking a stale module,
where a new term is a type error. The command writes the module the plugin would, and runs no
tests:

- **Options from the Vitest config.** It loads the project's config through `vitest/node`'s
  `resolveConfig`, as Vitest does, and reads the `glossary` options of the plugin named `given-js`,
  so the config stays the one place they are written. `--config` names another config file, and
  `--configLoader` picks the loader as Vitest's own flag does.
- **`--check` for CI.** Writes nothing and exits 1, naming the module, when it differs from what the
  glossary would generate. Regenerating in CI would hide a stale committed module, not catch it,
  and so would a test run before the check, since the plugin writes the module when Vitest starts.
- **The `given` command** is Core's, and each adapter installs it as its `given` bin, so a project
  that installs two adapters gets one command whichever bin its package manager links. Reading a
  runner's config is the adapter's job, since Core imports no runner: Core imports the adapter's
  `command` entry, the bin's own or the other as the project installs it
  ([Playwright's](2026-11-27-typescript-playwright-design.md#the-given-command)). The entry names
  the runner and the options only its configs take, such as `--configLoader`, which the command
  refuses when it reads no config of that runner, and reads the config `--config` names or the one
  its runner finds by itself: Vitest's `resolveConfig` finds it as `vitest` does, while Playwright,
  which offers no way to, has its adapter look for the files it would.
  Core keeps only what it needs before it can import an entry: each adapter's package, and how the
  names of its configs start, so that `--config` picks one or names the adapter a project lacks.

pytest-given needs no such command: a Python glossary is read when the test module is imported, and
`g['Guest']` looks the term up by name at runtime, so nothing is generated and nothing goes stale.
The .NET and JVM integrations generate their handles inside the build, a source generator and a
task wired before test compilation, so they cannot go stale either. `tsc` has no hook that runs a
generator, which is why Given.js needs the plugin, the command and `--check`. A project that
ignores the module instead of committing it runs `npx given glossary` before `tsc`, as the JVM's
task runs before compilation.

**The reporter builds the report's glossary** from the same file: it parses the table with
markdown-it, of which Python's markdown-it-py is a port, derives each term's ID, resolves every
term ref and definition ref. A term's ID is derived as the
schema's `GlossaryTerm.id` describes: lowercased, each run of characters other than ASCII letters and digits
folded to one `-`, and trimmed of `-` at both ends, so `Markdown glossary` is `markdown-glossary`.
A name with no ASCII letter or digit has no ID and fails the run. Unlike a slug, which keeps the
letters of every script, an ID keeps ASCII only. A term that a
stale generated module still names but the glossary no longer has raises in the step that refers
to it, as `g['…']` does for an unknown term under pytest. The reporter reads the glossary for
that check too, once per run before any worker starts, and hands it to the workers through
Vitest's `provide`, so no worker parses Markdown and a watch rerun checks the file as it is then.
The ID rule matters beyond the report:
a citation's `#view=glossary&term=<id>` must name the same term in a pytest report and a
TypeScript report of one glossary.

**A code glossary** builds terms in a module:

```ts
export const pg = glossary();
export const Guest = pg.actor('Guest', 'Person booking accommodation.');
export const book = pg.activity('book', 'Reserve a room for a stay.');
```

`actor`, `workObject`, `activity` and `section` mirror Python's, and calling the glossary itself,
`pg('redeems')`, declares a term without a kind, which kind inference from the stories settles
once [they land](proposed/2026-12-04-typescript-stories-design.md). The adapter's `glossary: {
module: 'tests/language.ts' }` option registers it, and each term keeps its source location for
the report. One glossary per suite, as in Python: the module exports exactly one. The reporter
imports the module itself, in the main process, through `vitest.import`, which runs it through
Vite as the workers run test files and maps its call sites the same way, so the report holds every
term whether or not a test file imported the module. Workers check nothing for a code glossary:
its handles are its terms, and a hand-written `term(…)` it lacks fails the run in the reporter.
TypeScript reaches a term through its variable, so there is no `pg['Guest']` lookup. Watch mode
reloads the module on change; under `experimental.viteModuleRunner: false`, `vitest.import` is
Node's own `import()`, whose cache nothing clears, so a watch run keeps the module it first read.

## Runtime capture

### Finding the current test

Vitest runs one test at a time per worker, so the current test is one slot per worker. The Vite
plugin sets Vitest's `runner` option to Given.js's runner. It extends the `TestRunner` that Vitest
exports and overrides only hooks of Vitest's [runner API](https://vitest.dev/advanced/runner). It
sets the current test in `onBeforeTryTask`, before each attempt's hooks, and clears it in
`onAfterRetryTask`, after the attempt's teardown. Vitest loads the runner once per worker but
imports Core once per test file, so the slot lives on the global object. `scenario(…)` put the
scenario's metadata in the test options' `meta`, which Vitest copied onto the task at definition.

Vitest has one `runner` slot, which a project or a tool may already fill. The plugin lets Vitest
resolve the configured runner from the project, as it would without Given.js, and swaps in its own
in `configureVitest`. It hands the configured runner to Given.js's, which extends it instead of
Vitest's `TestRunner`, so its hooks still run where Vitest would run them, beneath Given.js's. The
plugin has Vite process `@given-js/vitest` as it processes test files, so the runner imports the
worker's own copy of Vitest; one that Node loaded from `node_modules` under another spelling of the
path, such as a Windows 8.3 short name, would see none of the worker's tests.

The current test is a `TestIdentity`: Vitest's task ID, the titles a message names it by, and,
for a `test.for` case, its row and custom ID, found through the scenario ID in `meta` (see
[Parameterized scenarios](#parameterized-scenarios)). The reporter receives the same task ID, so
the two meet without matching names.

An attempt that starts while a test is current means two tests share the worker concurrently.
When either is a scenario, one could record the other's steps, so both fail with a message naming
`test.concurrent` (see [Open questions](#open-questions)). The test that was running goes on
unrecorded, and a scenario starting while it still runs fails as well. Two tests without scenario
record nothing and run concurrently as they would without Given.js.

A mistake Given.js refuses in a worker, such as these overlaps, a span around a substitution or a step
after the test body, throws a `GivenError`. It fails its test, and the run as well: the runner
keeps each attempt's `GivenError`s in the test's `meta` before Vitest drops those of a
`test.fails` that failed as expected, and the reporter writes no report while a test, block or file
holds one. It prints each message instead, as it prints a refused grouping.

### Recorders

One recorder per test, created by the first step and emptied whenever the test starts, so a
retry records afresh. It holds the open step: the one the last step line opened, or a
`When.helper` call's while the call runs, which restores the step open before it when the call
returns or its promise settles.

A helper call's step and the step lines inside it live in a frame that an `AsyncLocalStorage`
carries through the call, so it follows the async call tree, not the order calls start in. Two
helper calls under `Promise.all` are then siblings, each holding its own steps, where one slot per
test would nest the second inside the first. Playwright's `test.step` follows the same tree, so a
helper's step sits where Playwright's own step tree puts it, as the
[Playwright spec's spike 2](2026-11-27-typescript-playwright-design.md#spikes) found. Step lines
of one frame still share its open step (see [Steps](#steps)).

A step outside any test (an unawaited promise from a finished test, a module's top level) records
nothing and warns once. A step in a test without `scenario` records nothing and warns once per
test.

### From worker to reporter

Tests run in workers, and the reporter runs in the main process. The runner's `onAfterRetryTask`,
after every hook and teardown of the attempt, writes the recorded case into `task.meta`, which
Vitest serializes to the main process, and the reporter reads it from `testCase.meta()`.

What crosses is Core's own recorded case: steps with each substitution's expression, the case's row and
its outcome. It never leaves the run, so it carries no version, as pytest-given's pytest-xdist
hand-off carries none.

`task.meta` does not tell attempts apart. Vitest starts a retry only after the failed attempt has
finished, so each attempt replaces the one before, and what is left at the end of the run is the
last attempt.

At the end of the run the reporter turns every scenario result into a case, with its recorded
steps if any and an empty step list otherwise, so a scenario that narrates nothing still appears.
Then it builds the report.

### Shards

Vitest's `--shard` splits one run across machines by test file, so the cases of one `test.for`
stay together. The report still holds every file's scenarios, and a shard writes no report of its
own. Vitest merges sharded runs through its blob reporter: `vitest --merge-reports` replays every
shard's results into the configured reporters, with the task IDs, `task.meta`, suite errors and
`fails` flags of an unsharded run ([spike 6](#spikes)). The reporter then builds one report from
the merged results, as it does for an unsharded run.

### Projects

A Vitest config can define several `projects`, and `vitest` runs them all. Given.js records one
project per run. The plugin hands its workers the locale and a configured runner through the
environment, which every project's workers share, so two projects in one run would share one
locale and one configured runner. With several projects selected, the plugin fails
the run as it starts and says to pick one with `vitest --project <name>`, which drops the others
before any is set up. A config's browser instances are projects too, and count the same. The
project Vitest adds for benchmarks runs no tests, so it does not count, and its files are left out.
Nor does a project without the plugin in its own `plugins`: it keeps Vitest's own runner and
records nothing, so a plain project runs beside a narrated one.

A config that offers several projects to pick from, through `projects` or two or more browser
instances, writes its report to `<output>/<project>/report.json`, the project's name with what a
file name cannot hold percent-encoded, `%` too, so runs of its projects never overwrite each
other's reports. A config without
writes `<output>/report.json`.

`vitest --merge-reports` reads every blob it is given, whatever project wrote it, so a merge takes
`--project` too, and the report holds the files of that project alone. One directory of blobs
from every project and shard thus gives each project's report, one merge per project. A merge
holding no file of the selected project writes no report and says so.

`npx given glossary` takes no `--project`: reading one project's options would start Vitest, and
with it the plugin, which writes the module before `--check` could compare it. A project whose
`given()` plugin sits in a config file of its own is reached with `--config`.

### Outcomes

| Runner outcome | Status |
|---|---|
| passed | `passed` |
| failed, timed out | `failed`, or `error` when the error came from a `beforeEach` or `aroundEach` hook, or from an `afterEach` hook, a cleanup, `onTestFinished` or a fixture's teardown after a passing body |
| `test.fails` whose body failed | `xfailed` |
| `test.fails` whose body passed | `failed` |
| `test.fails` whose `beforeEach` hook failed | `error` |
| skipped, `test.todo` | `skipped`, with Vitest's note or `todo` as `reason` |
| a `beforeAll` hook that failed | `error` for each scenario under it that never started, with the hook's error |

Vitest reports a `test.fails` that failed as passed, a `beforeEach` hook's error included, and the
reporter reads the task's `fails` flag beside it, so `xfailed` is never guessed.

The runner tells a hook's error from the body's ([spike 2](#spikes)). Vitest calls its `runTask` in
place of the test function once every `beforeEach` hook has passed, which marks that the body
started, and its `onTaskFinished` before the after hooks, where the runner counts the task's
errors. Vitest sets test-scoped fixtures up inside the test function, so a fixture's setup error
records `failed`. A fixture a `beforeEach` hook uses is set up in that hook, and its error records
`error`.

A test Vitest retried records its last attempt, by the schema spec's rule for
[retries](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#statuses): a test that failed once and
passed on its retry is `passed`, with the retry's steps. Soft assertions (`expect.soft`)
that failed record the first as the error and the rest as its
[further errors](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#further-errors).

A skipped or xfailed case keeps its own reason on its parameter table row
(`ParameterCase.reason`), and the grouped scenario's status is rolled up from its cases as the
schema describes.

### Tracebacks

The recorder builds `ErrorInfo` from the error the runner reports:

- **Frames**: Vitest hands over parsed, source-mapped frames (`stacks`). Paths are relative to the
  project root, and `code` is the source line.
- **`is_internal`** is true for frames under `node_modules`, in `node:` modules, and in the
  `@given-js` packages.
- **`message`** is the error's `message`, without its name.
- **`error_tail`** is `Name: message`, as V8 prints it, then the runner's diff of expected and
  actual values, so the diff shows below the frames rather than as the headline.
- **Causes** come from `error.cause`, root first, where the runner hands it over. The connector
  reads "The error above caused the one below." An `AggregateError`'s inner errors are left out, as
  the JVM leaves out suppressed exceptions.

### Identities, suites and slugs

The identity fields take what a JavaScript developer already sees, with ` > ` as Vitest prints a
full name:

| Field | Value | Example |
|---|---|---|
| `id` | The file relative to the project root, each `describe` title, and the scenario's title as declared, joined as the runner joins them. | `tests/coffee.test.ts > Coffee machine > Paying for a coffee` |
| `case_identity.id` | The case ID (see [Parameterized scenarios](#parameterized-scenarios)). | `2, true` |
| `case_identity.node_id` | The case's full name as Vitest prints it, then the case ID in brackets, so it is unique and never positional. | `tests/coffee.test.ts > Coffee machine > Paying for a coffee [2, true]` |
| `suite` | The file's directory segments, the file name, then each `describe` title. | `["tests", "coffee.test.ts", "Coffee machine"]` |
| `slug` | The file name without its test suffix and extension, and the title folded to lowercase words joined by `-`. | `coffee/paying-for-a-coffee` |

Two scenarios with the same `id` (one title declared twice in one block) get ` (2)` appended to the
later one's title, with a warning. The schema's uniqueness check then holds.

The project root is the directory holding `package.json` nearest Vitest's configuration file.
The slug's folding keeps letters and digits of every script, so a title in German or Japanese keeps
its words.

The reporter makes slugs unique after grouping, by the escalation the schema spec's
[Slugs](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#slugs) describes: where two collide, the
case ID comes back first for a per-case scenario, then the directories above the file, innermost
first. Reading a report refuses two equal slugs, so a mistake here fails loudly in
`pytest-given report`.

## The report

At the end of the run the reporter writes one report JSON, `report.json` in the output directory,
with the published schema's URL as `$schema`. Scenarios are listed in the order of each one's first
case as Vitest discovered it, since readers keep the order the JSON lists.

`metadata.tools` names a language for each language the scenarios are written in (`TypeScript`
with the `typescript` package's version where one is installed, `JavaScript` with the ECMAScript
edition the runtime supports), the runtime (`Node.js` and its version), the runner (`vitest` and
its version) and the recorder (the adapter package and its version). It names no `builder`, since the recorder built the report.

The rest of `metadata` follows the pytest recorder's:

- **`project`** is the `name` in the project root's `package.json`, or the root directory's name
  where it has none. It also fills `{project}` in a source-link template.
- **`commit_sha`** comes from the CI variables pytest-given reads (`GITHUB_SHA`, `CI_COMMIT_SHA`,
  `BUILDKITE_COMMIT`), then `git rev-parse HEAD`, and is `null` outside a Git checkout. It fills
  `{sha}`, so `pytest-given report --source-link github` links each scenario to its line at the
  commit that ran it.
- **`title`** and **`report_url`** come from the adapter's `title` and `reportUrl` options, as from
  `--given-title` and `--given-report-url`.

Each scenario's `source` is its `scenario(…)` call, relative to the project root, which is all a
source link needs.

The packages document the lowest `pytest-given` that reads the reports they write. A release that
writes a v1 addition raises it. The schema's versioning across recorders is the schema spec's
[Other languages](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-11-22-language-neutral-schema-design.md#other-languages).

## Running it

```ts
// vitest.config.ts
plugins: [given({ output: 'reports/given', formats: ['html'] })]
```

Outputs are opt-in, as with pytest-given: without an `output` option or the `GIVEN_OUTPUT`
environment variable naming a directory, a run writes nothing. With one, it writes `report.json`.

`formats` (`html`, `md`), or `GIVEN_FORMATS`, also renders the report at the end of the run
through pytest-given, run by the command in `PYTEST_GIVEN_COMMAND` or, by default, as the release
Given.js was tested with. Core ships a script that runs that release and the script's uv lock, which
pins pytest-given and its dependencies by version and hash, and `uv run` refuses a package that
differs; `uvx` would not, since it takes hashes without checking them. A missing `uv` is a warning
that says to install it, never a failed run. On Windows, another command that cannot start adds that
a `.cmd` launcher such as `npx` runs through `cmd /c`, since Node.js starts none by itself. The
JSON is written either way.

`npx given report`, `citations` and `delta` run pytest-given's commands of those names the same way,
with the arguments as written, so a user types no unpinned `uvx pytest-given`.

## What this asked of the schema

Checked against Vitest, Playwright and Jest, the language-neutral schema had four gaps, which its
spec closed:

1. **`expression` leaves the report.** The schema spec said every language has an interpolation's
   source text. A tagged template does not hand it over, and source reading can fail. No reader of
   a report needed it, so the report drops it on values and term refs.
2. **`ErrorInfo.further`.** Soft assertions record several errors for one test, in Playwright,
   Vitest, JUnit's `assertAll` and xUnit's `Assert.Multiple`, and `error` held one.
3. **A `runtime` tool role.** The same TypeScript runs on Node.js or Bun, and a Node.js upgrade
   belongs in the delta's version warnings as a runner upgrade does.
4. **Encoded IDs in fragments.** `#scenario=` and citations accept an `id` or `node_id` besides a
   slug, and JavaScript IDs hold titles: spaces, `&`, `#`. The schema spec has writers
   percent-encode them and readers decode them.

It also lists the status mappings for Vitest's and Playwright's outcomes, and states that a
retried test records its last attempt. Nothing else in pytest-given changes for this design.

## Repository and testing

The TypeScript code lives in a repository of its own, `given-js`, a pnpm workspace with one
package per box of the [Architecture](#architecture). Its CI runs on Node.js 22 and the current
release, against Vitest 5. This spec moved here when the repository was created.

- **Golden reports.** The coffee shop and hotel booking examples, ported to Vitest, and the coffee
  shop once more as plain JavaScript files with no type checks and no source maps of their own,
  write their reports into `examples/`. The committed JSON
  is compared without the fields every run rewrites (timestamps, durations), and the Markdown that
  `pytest-given report` renders from it makes a change's effect readable in review, as the `.md`
  reports do in pytest-given.
- **The contract.** Every golden report is validated against the published
  `report-v1.schema.json`, and then read by `pytest-given report` twice: the release the packages
  name, and pytest-given's main branch. The second run shows a reader change before it is
  released.
- **Grouping and the glossary** have unit tests of their own, following the per-case columns spec's
  verification cases and pytest-given's glossary tests, so the two recorders' rules can be
  compared case by case.
- **Unit tests** cover the tag, source reading, the value printer, the recorder and the report
  writer without a runner.
- **End-to-end tests** run the example suites under Vitest and compare the reports with the
  committed ones. A fixture suite of two files runs in two shards and merged, and its report must
  equal an unsharded run's.
- **Self-report**: the TypeScript packages' own tests narrated with them, in [its spec](2026-12-06-self-report-design.md).

**Skills.** pytest-given's skills say `pytest` and Python spellings throughout, so Given.js ships
its own, one for each of pytest-given's five, in `@given-js/vitest`'s `skills/` and as a copy in
`@given-js/playwright`'s.
`npx given skills install` mirrors them into `.claude/skills` (`--dest` names another directory),
and `--check` reports drift, as pytest-given's `skills install` does:

- **Authoring** restates the narration rules with the TypeScript spellings: step lines as tagged
  templates, `scenario(…)` on `test` and `test.for`, `cases`, `named`, phrases, `fmt`, `literal`,
  `When.helper`, `Pg`. It also states the rule the spellings serve: removing Given.js from a test
  is deleting lines.
- **Reviewing** keeps pytest-given's rubrics for judging step text against each step's code and drops
  its tooling. It has no lint to run until the [narration lint](2026-11-27-typescript-lint-design.md)
  lands, and no source view to read beside the narration: pytest-given's `--given-md-source` reads a
  Python test function and exists only in the plugin, so a reviewer opens the test file at each
  scenario's `source`.

- **Navigating** answers questions from the report JSON. It says what differs from a pytest report,
  such as an `id` made of titles and the scenarios `vitest -t` marks as skipped.
- **Citing** and **delta** run pytest-given's commands through `npx given`. A title is part of the
  `id`, so a placeholder citation names the slug, which needs no encoding, and the rename log matters
  for every retitled test.

They name no skill of pytest-given's: installing one would take an unlocked pytest-given, and a
project would have two sets that disagree on the runner.

## Phases

1. **Spikes** (below).
2. **Vitest MVP.** Core, the Vitest adapter and reporter, steps, tagged templates with source
   reading, phrases, `fmt` and `literal`, `attach`, `When.helper`, `scenario(…)` on `test` and
   `test.for`, `cases` and `named`, grouping,
   unique slugs and the report writer, with the TypeScript and the plain JavaScript examples. Term
   refs through `Pg['Guest']` against a hand-written module, resolved against the Markdown
   glossary.
3. **The glossary.** The generated `Pg` module and its `.js` and `.d.ts` form, regenerated by the
   Vite plugin and by `npx given glossary`, which `--check` turns into a CI check; code glossaries.
4. **Stories.** Moved to [their own spec](proposed/2026-12-04-typescript-stories-design.md): stories and
   pins, and kind inference over their clauses.
5. **Shared steps.** `Given` steps from `beforeAll`, leading each scenario of the hook's block (see
   [Setup as `given` steps](#setup-as-given-steps)).
6. **Shards and the skills.** Merged shards, the authoring and reviewing skills, and one Vitest
   project per run (see [Projects](#projects)).

## Spikes

1. **Source reading under Vitest.** *Done.* `module.findSourceMap` maps nothing under Vitest, and
   the stack text that Vite's interceptor writes maps every call site, a plain `.js` file's
   included. The same holds under Playwright Test, and `node:test` needs no mapping. The cost is
   in [Source reading](#source-reading).
2. **Hook errors.** *Done.* A custom runner tells a `beforeEach`, `aroundEach` or `afterEach` hook's
   error, a cleanup's and a fixture teardown's from the body's, through `runTask` and
   `onTaskFinished`, under every pool and the native module runner. A test-scoped fixture's setup
   error cannot be told apart and records `failed` (see [Outcomes](#outcomes)).
3. **Shared steps.** *Done.* The same runner keeps a stack of running blocks through
   `onBeforeRunSuite` and `onAfterRunSuite`, whose innermost is the block whose `beforeAll` hook is
   running. No runner hook marks the end of a block's `beforeAll` hooks or of a test's run with its
   `aroundEach` hooks, so the runner wraps its `trace` method, through which Vitest names those
   stretches (`suite.beforeAll`, `run.test`) for OpenTelemetry from 5.1.0 on. Concurrent blocks
   break the stack, which the runner detects (see [Setup as `given` steps](#setup-as-given-steps)).
4. **The row of a `test.for` case.** *Done.* Vitest keeps the row in a closure, so the rows go
   through `cases(…)` and each case's index comes from its position among the tests carrying its
   scenario ID (see [Parameterized scenarios](#parameterized-scenarios)).
5. **Soft assertions per step.** *Done, and not used.* `expect.soft` adds its failure to the
   task's errors when it fails, so counting them each time a step opens would give every failure
   to its step, awaited soft assertions and retries included. The report has no place for it: a
   step carries no error (see [Steps](#steps)), so soft failures record as the scenario's further
   errors.
6. **Merged shards.** *Done.* `vitest --merge-reports` hands the reporter the task IDs, `task.meta`,
   suite errors and `fails` flags of an unsharded run, identical down to the reporter's output.

## Risks

- **Source reading is the foundation.** A runner whose stack traces are not mapped to the original
  file, a library that replaces `Error.prepareStackTrace` with one that does not map, or a bundler
  that inlines test files, leaves every substitution without an expression. Text still reports, and only
  varying substitutions in grouped scenarios fail, with a message naming the cause. The same leaves
  `cases(…)` unchecked at collection.
- **Two implementations of grouping and the glossary.** The TypeScript rules can drift from
  pytest-given's: a table pytest-given would refuse, or a term ID derived differently. The per-case
  columns spec stays the one authority, the tests follow it case by case, and reading a report
  refuses what the schema can see, such as repeated column IDs, empty or equal slugs and malformed
  suites. A table that misleads within a valid shape is what no reader catches.
- **Two glossary parsers.** markdown-it and markdown-it-py share their parsing rules. A project
  whose Python and TypeScript suites share a glossary is where a disagreement would show, as one
  term with two IDs.
- **TypeScript 7.** The native compiler ships with a different, still-settling API, which is why
  the recorder parses with a parser of its own.
- **Steps as statements meet lint configs.** typescript-eslint's `recommended` configs report a
  tagged template standing alone, so every project using them sets `allowTaggedTemplates` until the
  ESLint plugin's `recommended` config does it (see [Steps](#steps)).
- **Runner churn.** Vitest has changed its reporter API in recent majors, and its `TestRunner`
  export too, which earlier majors named `VitestTestRunner` under `vitest/runners`. The adapter
  keeps Vitest-specific code to its runner and reporter, and the runner overrides only hooks the
  runner API documents.
- **Version skew** between an npm release and a PyPI release. A report that uses a v1 addition
  needs a `pytest-given` that knows it, which the packages document and the `formats` command pins.

## Open questions

- **Concurrent tests.** A body that receives the test context could bind its steps to it, as
  Vitest asks of `expect` in concurrent tests. Worth it only if users ask.
- **A case's row from Vitest.** An API that hands the adapter each `test.for` and `test.each`
  case's row, such as the row on the task, would retire `cases(…)`. Worth proposing to Vitest.
- **Array rows.** A `test.for` scenario could read column names from the body's parameter list,
  as the source reader already parses the file, to accept `[1, false]` rows.
- **Nesting in a test body.** A callback form beside the step lines, ``When`…`(() => …)``, would
  nest steps in a test body. Removing it restructures a test, which is why the design leaves it
  out. Worth it only if users ask.
- **A Vite plugin** that passes substitution source text at transform time, for Vitest suites where source
  maps are switched off.
- **Several Vitest projects per run.** Given.js records one project per run (see
  [Projects](#projects)). Several would need each project's options in its own workers. A lead:
  `configureVitest` receives each project, and the serialized config a project's runner is
  constructed with carries that project's `env` (Vitest 5.1). The plugin could put the glossary
  and the locale into `project.config.env`, and the runner's constructor hand them to Core's
  `configure(…)`, so only the adapter changes. The base runner is harder: Given.js's runner
  extends it when its module loads, which happens once per worker, not per project.
- **A shared conformance corpus.** Report JSON files that pytest-given's readers accept or refuse,
  published by pytest-given, would let every recorder test against the same cases.

## Left to the builder

- The parser that source reading uses.
- The value printer's `util.inspect` options.
- How grouping lays out its comparison.
- Whether the glossary generator also runs as a TypeScript language service plugin.
