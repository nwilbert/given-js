# TypeScript ESLint Plugin — Design Spec

## Goal

Bring the rules of pytest-given's [narration lint](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-07-05-narration-lint-design.md)
that read a step's code to Given.js, under both adapters, as an ESLint plugin,
`@given-js/eslint-plugin`. The plugin's rules read `@given-js/<rule>`, as ESLint names a scoped
plugin's rules.

They read the code statically, so a finding shows in the editor, before any run. The rules that need
the built report run in Core, and the [narration lint](../2026-11-27-typescript-lint-design.md) spec
holds them, with the reason for the split.

## Non-goals

- Judging whether a step's text means what its code does. A rule compares structure, and the
  reviewing skill reads the meaning.
- The rules that need the report: a scenario's phases, tags, avoided words and unused terms.
- Fixing what a rule finds. Most findings ask for other code or other text, which the author knows.
- Following a call into the function it names, `.helper` functions excepted. A plain function that
  checks counts by its name, as in pytest-given.

## The plugin

The plugin ships a `recommended` config with the severities of the [rules](#the-rules) below. Each
rule takes the Python rule's name where one exists, and the table gives the matching .NET and JVM id.
`// eslint-disable-next-line @given-js/conditional-check` silences a rule, in place of
`given_lint_ignore` for these rules.

It depends on `@given-js/core` at its exact version, as the adapters do, for the title tokens, the
glossary and the names of its messages. Its peer dependencies are `eslint` and `typescript-eslint`,
whose ranges start at the lowest versions CI proves.

**When in doubt, a rule is silent.** A rule reports only what it can read. A step it does not
recognize, rows it cannot see or a function it cannot find are no finding.

### What a step is

A rule knows a step, `attach`, `fmt`, `literal`, `cases` and `scenario` by where the name comes from,
not by the name itself: an import from `@given-js/vitest`, `@given-js/playwright` or
`@given-js/core`, under an alias or through a namespace import too. A local function named `When` is
no step.

This needs no type information, so the plugin works in a JavaScript suite, which Given.js supports
and ESLint often lints without types. Where the parser provides types, they add two things:

- A step re-exported through a module of the project is recognized, by asking the type checker for
  the declaration behind the name and taking one in any `@given-js` package. The package matters, not
  which one: `@given-js/vitest` re-exports Core's steps, while `@given-js/playwright` declares its
  own, and each adapter declares its own `scenario`.
- `non-boolean-phrase` runs, which is about a type. Without types it reports nothing.

### A step's code

A step's code is what the integration's step lines leave implicit: the statements after a step's
line, up to the next step's line in the same block or the end of the block. For
``When`…`.Then`…` ``, the statements are the code of both steps, and `empty-step` reports them once.

The runtime draws the line elsewhere: a step stays open until the next step opens, so a step in an
`if` keeps the statements after the `if`, and a step in a plain helper's body keeps the caller's
statements after the call. The lint reads the block, as pytest-given reads a `with` block, and a
step whose code goes on past its block reads as shorter than it runs. A `Then` in a plain helper
whose check the caller makes is reported by `then-without-check`, which is the fix it points to:
put the check after the step, or narrate the helper with `Then.helper`.

**A `.helper` step's code** is the body of the function it wraps, or the expression of an arrow
function without a block. A function passed by name is read where the file declares it.

**A call to a `.helper` function** is a step of its own, as at runtime:

- One of the open step's phase nests in it, and counts as part of its code. So a `Then` whose code
  only calls `Then.helper` functions checks, as the coffee shop example's do, and what each helper
  checks is judged where the helper is declared.
- One of another phase ends the open step's code. The statements after it, up to the next step's
  line, belong to no step.

A rule finds the helper behind a name in the same file through its scope, and in another file through
the type checker. Without types, a call to a function imported from a module of the project may be a
helper, so `then-without-check` and `action-in-then` skip a step or test that has one.

### What a check is

A *checking call* is one of:

- A matcher called on `expect(…)`, `expect.soft(…)`, `expect.poll(…)` or `expect.element(…)`, with
  `.not`, `.resolves` or `.rejects` between them or not, so `await expect(() => …).toPass()` checks.
  A matcher on `expectTypeOf(…)` counts too.
- `expect.unreachable()`, as pytest-given counts `pytest.fail`.
- A call on `assert` (Node's `node:assert`, chai), or `assert(…)` itself.
- A call whose name is `assert`, `verify` or `should`, or starts with one of them and a capital:
  `assertPaid(…)`, `receipt.verifyTotal(…)`.

Any other call on `expect` checks nothing: `expect.any(…)`, `expect.objectContaining(…)`,
`expect.extend(…)`, `expect.configure(…)`, `expect.assertions(…)`.

The shared setting `settings['given-js'].checks` adds names to the list, as globs over the callee as
it is written: `['getBy*', 'softly']`. It is a setting and not a rule's option, since four rules read
it.

`check-outside-then` takes only the first three kinds, as pytest-given takes only an `assert`
statement: `verifyEmail()` under ``When`I verify my email` `` is an action.

**A check in a callback** belongs to the step whose code holds the callback. It is conditional when
the callback is one of an array's iteration methods (`rows.forEach(…)`), which may run it never, and
runs in any other call (`vi.waitFor(…)`, `test.step(…)`).

### The glossary

`unknown-term` reads the shared setting `settings['given-js'].glossary`. ESLint runs its rules
synchronously, so the plugin can neither load the runner's config, as the `given` command does, nor
the module that the adapter's `glossary: { module }` names. The setting takes instead:

- `{ file }`, the adapter's option for a Markdown glossary, which Core's reader reads synchronously.
  A project defines it once and imports it into both configs. ESLint resolves a relative path from
  its `cwd`.
- The `glossary()` object itself for a code glossary, which the ESLint config imports.

```ts
import { pg } from './test/glossary.ts';

export default [given.configs.recommended, { settings: { 'given-js': { glossary: pg } } }];
```

Without the setting, `unknown-term` reports nothing.

## The rules

The first phase holds the rules that catch a narration its code does not back, and rarely misfire:

| Rule | .NET/JVM id | Severity | Reports |
|---|---|---|---|
| `@given-js/empty-step` | `GIVEN101` | error | A step whose code has no statement that does anything, or, for `When` and `Then`, only `attach` calls. |
| `@given-js/then-without-check` | `GIVEN102` | error | A `Then` with no checking call. |
| `@given-js/unused-interpolation` | `GIVEN106` | warn | A substitution naming a local or parameter the step's code never uses. |
| `@given-js/untagged-template` | | error | A template literal with substitutions passed to a step as an argument, ``When(`I pay ${euros}`)``, whose values the report never sees. |

The second holds the rest:

| Rule | .NET/JVM id | Severity | Reports |
|---|---|---|---|
| `@given-js/conditional-check` | `GIVEN103` | warn | A `Then` whose checks all sit under an `if`, a loop, a `switch`, a `catch`, an array's iteration callback, or a `&&`, `\|\|`, `??`, `?.` or `?:`. |
| `@given-js/check-outside-then` | `GIVEN104` | warn | A check in a `Given`'s or `When`'s code, a ``When`…`.Then`…` `` step's code excepted. |
| `@given-js/action-in-then` | `GIVEN105` | warn | No `When` performs an action, and a `Then` folds it into its check. |
| `@given-js/phase-in-setup` | `GIVEN002` | error | A step where the runtime takes none of its phase, in a hook, a fixture or a cleanup. |
| `@given-js/phase-nesting` | `GIVEN003` | error | A step of one phase in the function a `.helper` of another phase wraps. |
| `@given-js/title-placeholder` | `GIVEN010` | error | A placeholder in a scenario's title that is no key of its rows, or a `{name}` in a `.helper` text that is no parameter. |
| `@given-js/unknown-term` | `GIVEN011` | error | A title's term token naming no glossary term. |
| `@given-js/dynamic-step-text` | `GIVEN013` | warn | A step called with a string built at run time any other way than `untagged-template` reports. |
| `@given-js/non-boolean-phrase` | | error | A phrase, a conditional whose test is a bare name and whose branches are string literals, whose test is not typed `boolean`. |

pytest-given's decisions carry over, in TypeScript's terms:

- **`empty-step`**: an empty statement, a directive, an expression statement of a constant and a
  declaration of types only do nothing. An `attach` alone is code for a `Given`, which arranges what
  it attaches. A step line followed directly by the next one is empty, as the authoring skill says,
  also where both are a `Given`. An empty `Then` has no check either, so `then-without-check` reports
  it too, as in pytest-given.
- **`unused-interpolation`** reads a substitution that is a bare name, or a bare name inside `fmt`
  or `literal`, whose expression the recorder records as that name. A phrase's test is a bare name
  too. Other expressions are skipped, as in pytest-given, and so is a name declared outside any
  function, such as a term destructured from the glossary's handle or the machine a suite shares. Under a `Given`, assigning to
  the name uses it too. A name in the text of another step is no use of it. A `.helper` text's
  `{name}` is out of scope: the runtime already ties it to a parameter, and an unused parameter is the
  compiler's to report.
- **`conditional-check`** leaves alone an `if` that fails on its own (`expect.unreachable()`,
  `assert.fail`, a `throw`), an `if` and `else` that check on every branch, and a loop or an
  iteration method over an array literal with at least one element that is no spread. A `Then.helper`
  call counts as a check here, and the helper's own code is judged on its own.
- **`action-in-then`**: a `When` acts when its code holds a call, a `new`, an `await` or an element
  access, the counterpart of pytest-given's subscript. A ``When`…`.Then`…` `` acts always, and its
  `Then` is left out of the scan, as a `when_then`'s is. A `Then` folds the action in when a call
  sits in a checking call's arguments, callbacks included: ``expect(() => machine.buy()).toThrow()``
  under a `Then` belongs in a ``When`…`.Then`…` ``.

The others are Given.js's own, or follow its runtime:

- **`phase-in-setup`** reports, in the editor, what the runtime refuses or drops:
  - a `When` or `Then` in a `beforeEach` or `beforeAll` hook, before the run call of an `aroundAll`
    hook, or in a fixture's setup;
  - any step in an `afterEach` or `afterAll` hook, after the run call of an `aroundAll` hook, in an
    `onTestFinished` or `onTestFailed` callback, or in a fixture's teardown, whether it stands after
    the `use` call or in an `onCleanup` callback;
  - any step in an `aroundEach` hook, and under Playwright any step in a `beforeAll` hook, which
    record nothing.

  It also reports what the runtime lets through: a `When` or `Then` in a fixture's setup under Vitest.
- **`title-placeholder`** reads a title as its runner fills it, and only where the cases are grouped:
  - Under Vitest, the title of a `test.for` or `test.each` whose rows `cases(…)` holds. `$name` and
    the phrase token `{name:a|b}` name a row key, and a property path, `$guest.name`, is refused as
    grouping refuses it.
  - Under Playwright, a title in a template literal beside `scenario({ row })`. A substitution is a
    row key as a bare name, or a conditional on one that words a Boolean.

  The keys are read from the rows where they are written as object literals, and from their type
  where there are types. A `.helper` text takes no term token, so `{@Guest}` there is reported with
  the fix: pass the term ref as an argument, and name its parameter.
- **`dynamic-step-text`** leaves alone a string literal, a template literal without substitutions, and
  a `const` that holds one of them.

The type checker does what `GIVEN011` does in step text, where a term ref is a property of the
glossary's handle and a misspelled term is a missing property. It does not see into titles, which are
plain strings to it, so `title-placeholder` and `unknown-term` check them. A handle generated from a
Markdown glossary keys each term by its canonical name, so two terms cannot collide as `GIVEN020`
reports on the other platforms. `GIVEN021` waits for
[stories](2026-12-04-typescript-stories-design.md).

**typescript-eslint's `no-unused-expressions`** reports every step written as a tagged template. The
`recommended` config turns its `allowTaggedTemplates` on, and comes after typescript-eslint's configs
for that to hold. The plugin's page gives the option for a project that sets the rule itself.

## Phases

1. **The package**, with step recognition, a step's code and the checks, the first table's rules, the
   `recommended` config and `settings['given-js'].checks`.
2. **The second table's rules**, with `settings['given-js'].glossary`.

A `coverage:eslint-plugin` gate holds the package at 100% from the first phase on. The rules' tests
use ESLint's `RuleTester`, each rule with and without type information. This repository's own ESLint
config uses the `recommended` config, on the narrated tests and on the examples, the JavaScript one
without types, which are the test against false reports.

A prototype of the first table's rules, run over them for this spec, found eight steps without code
that the first phase has to settle:

- Three narrated tests write two steps in a row, or put a step's arrangement elsewhere
  (`command.test.ts` twice, `reporter.test.ts` of the Playwright adapter). Their steps are merged or
  moved.
- `coffeeshop` surfaces a row's value in a `Given` with no code, in both languages, and the coffee
  kiosk's retried scenario has a `When` with none. They are rewritten, with their golden reports.
- `coffeeshop`'s skipped scenario has a `Then` that never runs, in both languages. It keeps it, with
  an `eslint-disable` comment.

It also found `isMobile` in the kiosk's `When`, a fixture that the step's code depends on without
naming it, which a comment silences too.

`test:packed` packs the plugin and lints an example with it. The release workflow publishes it with
the other packages under their one version, after the one-time setup
[docs/releasing.md](../../releasing.md) gives a new package.

Each phase updates the plugin's page under `website/docs/`, the narration lint's page, which announces
the plugin, and the authoring and reviewing skills. The reviewing checklist gains the plugin's
findings.

## Risks

- **TypeScript 7.** typescript-eslint's support for the native compiler decides when the rules can
  read types under it. Without types, all rules but `non-boolean-phrase` still run.
- **Web-first checks in setup.** Playwright suites wait with a check, `await expect(page)
  .toHaveURL(…)` in a `Given`, which `check-outside-then` reports. It stays `warn`, as pytest-given
  left its guard tolerance until a suite shows the noise.
- **Checks by another name.** A `Then` that checks through a plain function, such as Testing
  Library's `getByText(…)`, which throws, is an error until `checks` names it. If suites need long
  lists, `then-without-check` drops to `warn`.
- **ESLint's cache.** `eslint --cache` lints a file again only when the file or the config changes, so
  a term renamed in a Markdown glossary leaves its old titles unreported until then. The plugin's page
  says so.
