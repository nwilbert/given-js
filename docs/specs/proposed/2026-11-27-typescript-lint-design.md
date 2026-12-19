# TypeScript Narration Lint — Design Spec

## Goal

Bring pytest-given's [narration lint](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-07-05-narration-lint-design.md)
to Given.js, under both adapters. It has two halves, as in pytest-given: the runtime rules, which
read the built report and run in Core when the report is built, and the rules that read a step's
code, which become an ESLint plugin, `@given-js/eslint-plugin`. The plugin's rules read
`@given-js/<rule>`, as ESLint names a scoped plugin's rules.

pytest-given runs every rule at the end of the test run, on the steps that ran, so it never has to
tell a step from other code without running it. TypeScript's tooling turns that around: the type
checker knows a step by its type, and an ESLint rule reports in the editor, before any run. So the
rules that read code read it statically, and the runtime keeps only what needs the report.

## The runtime rules

`missing-phase`, `tag-shadows-term`, `avoided-word`, `unresolved-definition-ref` and the opt-in
`dead-term`, with pytest-given's names, defaults and messages in TypeScript spellings. An `ignore`
entry that matches nothing is a `stale-ignore` finding, always an error.

**Configuration.** Each adapter takes a `lint` option, in the Vite plugin's options under Vitest
and in the reporter's under Playwright, which mirrors the `given_lint*` settings:

```ts
given({
  lint: {
    enabled: true,
    rules: { 'missing-phase': 'error', 'dead-term': 'warn' },
    ignore: ['missing-phase: test/kiosk.test.ts > refunds > *', 'dead-term: legacy-*'],
  },
});
```

- **`enabled`** is the switch, off by default, as `given_lint` is. `GIVEN_LINT=true` or
  `GIVEN_LINT=false` sets it for one run over the option, as `--given-lint` and `--no-given-lint`
  do, and as `GIVEN_OUTPUT` sets the output. Core resolves both, as it resolves the other settings
  that mean the same in every adapter.
- **`rules`** maps a rule to `off`, `warn` or `error`, as `given_lint_rules` does with its
  `rule-id=level` entries. An unknown rule or level fails the run before any test runs.
- **`ignore`** holds globs, each optionally scoped to one rule with a `rule-id:` prefix, as
  `given_lint_ignore` does. A scenario's finding matches its scenario ID (`path > describe >
  title`), a case's finding its case's `node_id`, whose brackets match the case and are no glob
  class. A `tag-shadows-term` finding matches the tag, and a `dead-term` or
  `unresolved-definition-ref` finding the term's id.

**When off, the lint costs nothing and changes nothing**: no call site is kept, no rule runs, and
the report is the same whether the lint ran or not, as pytest-given requires.

**Where it runs.** The rules live in a `lint/` folder of Core, on `markdown/` and `glossary/`, and
`report/` runs them in `publishReport` on the report it has built, so each adapter's reporter gets
the findings from the call it already makes. A sharded run lints once, in the merge
(`vitest --merge-reports`, Playwright's `merge-reports`), and never in a shard. As in pytest-given, the lint is for whole runs: under a
filter or a single shard's report, an entry for a scenario that did not run is stale.

**Findings** print in one summary at the end of the run, one line each, errors first, and a run
with none prints that it has none, so a clean run reads apart from one with the lint off. An
`error` finding fails the run after the report is written, as pytest-given's `--given-lint` does,
the way each reporter already fails a refused run: the Vitest reporter sets `process.exitCode`,
and the Playwright reporter returns the status `failed`, or throws once it has printed under
`merge-reports`, which ignores the status.

**Call sites.** A finding points at a step's call site, which source reading already finds, so
the recorder keeps it with each step while the lint is on, as pytest-given keeps
`CapturedStep.source`, and the adapter carries it to the reporter beside the step. It never goes
into the report.

## The ESLint plugin

`@given-js/eslint-plugin` is built on typescript-eslint, so its rules see types, and ships a
`recommended` config. Each rule takes the Python rule's name where one exists, and the table gives
the matching .NET and JVM id. `// eslint-disable-next-line @given-js/conditional-check` silences a
rule, in place of `given_lint_ignore` for these rules. Its peer dependencies are `eslint` and
`typescript-eslint`, whose ranges start at the lowest versions CI proves, as the adapters' do.

**What a step is.** A rule knows a step, `attach`, `fmt`, `literal` and `scenario` by the type
checker's symbol for the callee, declared in `@given-js/core` and re-exported by both adapters, not
by its name. An alias, a re-export or a namespace import is still a step, and a local function named
`When` is not.

**A step's code** is what the integration's step lines leave implicit: the statements after a
step's line, up to the next step's line in the same block or the end of the block. A
`.helper` step's code is the body of the function it wraps.

The runtime draws the line elsewhere: a step stays open until the next step opens, so a step in an
`if` keeps the statements after the `if`, and a step in a plain helper's body keeps the caller's
statements after the call. The lint reads the block, as pytest-given reads a `with` block, and a
step whose code goes on past its block reads as shorter than it runs. A `Then` in a plain helper
whose check the caller makes is reported by `then-without-check`, which is the fix it points to:
put the check after the step, or narrate the helper with `Then.helper`.

**The glossary.** ESLint runs its rules synchronously, so the plugin cannot load the runner's config
to find the glossary as the `given` command does. The rules that need it read the shared setting
`settings['given-js'].glossary`, which takes what the adapter's `glossary` option takes. A project
defines it once and imports it into both configs: ESLint loads its config as a module, so a
code glossary arrives built and a Markdown glossary is read with Core's synchronous reader. Without
the setting, `unknown-term` reports nothing.

| Rule | .NET/JVM id | Severity | Rule |
|---|---|---|---|
| `@given-js/phase-in-setup` | `GIVEN002` | error | A step the runtime refuses or drops for where it stands: a `When` or `Then` in a `beforeEach` or `beforeAll` hook or a fixture's setup; any step in an `afterEach`, `afterAll` or `aroundEach` hook or after a fixture's `use` call; and under Playwright, any step in a `beforeAll` hook. |
| `@given-js/phase-nesting` | `GIVEN003` | error | A step of one phase in the function a `.helper` of another phase wraps. |
| `@given-js/title-placeholder` | `GIVEN010` | error | A `$name` in a scenario's title naming no key of its rows (`test.for`'s under Vitest, `scenario({ row })`'s under Playwright), a `{name}` in a `.helper` text naming no parameter, or a malformed brace token in either. |
| `@given-js/unknown-term` | `GIVEN011` | error | A title's or a `.helper` text's term token naming no glossary term. |
| `@given-js/untagged-template` | | error | A template literal passed to a step as an argument, ``When(`I pay ${euros}`)``, which is a plain string. |
| `@given-js/dynamic-step-text` | `GIVEN013` | warn | A step called with a string built at run time. |
| `@given-js/non-boolean-phrase` | | error | A phrase, a conditional whose test is a bare name and whose branches are string literals, whose test is not typed `boolean`. |
| `@given-js/empty-step` | `GIVEN101` | error | A step whose code has no statement that does anything, or, for `When` and `Then`, only an `attach` call. |
| `@given-js/then-without-check` | `GIVEN102` | error | A `Then` with no checking call. |
| `@given-js/conditional-check` | `GIVEN103` | warn | A `Then` whose checks all sit under an `if`, a loop, a `switch`, a `catch`, or a `&&`, `\|\|`, `??`, `?.` or `?:`. |
| `@given-js/check-outside-then` | `GIVEN104` | warn | A checking call in a `Given`'s or `When`'s code, a ``When`…`.Then`…` `` step's code excepted. |
| `@given-js/action-in-then` | `GIVEN105` | warn | No `When` performs an action, and a `Then` folds it into its check. |
| `@given-js/unused-interpolation` | `GIVEN106` | warn | A substitution naming a local or parameter the step's code never uses. |

`phase-in-setup` and `phase-nesting` report in the editor what the runtime refuses when the code
runs, and `phase-in-setup` also what the runtime leaves unchecked: a fixture's steps under Vitest.

A *checking call* is a call chain rooted at `expect` that ends in a matcher, whatever stands
between them (`expect.soft`, `expect.poll`, `expect.element`, `.not`, `.resolves`, `.rejects`), so
`await expect(() => …).toPass()` checks; `expect.unreachable()`, as pytest-given counts
`pytest.fail`; a call on `assert` (Node's `node:assert`, chai); or a call whose name starts with
`assert`, `verify` or `should`. `expect.assertions` and `expect.hasAssertions` check nothing of
their own and do not count. A rule option extends the list.

The rules carry pytest-given's decisions over, in TypeScript's terms:

- **`empty-step`**: an empty statement, a directive and an expression statement of a constant do
  nothing.
- **`conditional-check`** leaves alone an `if` that fails on its own (`expect.unreachable()`,
  `assert.fail`, a `throw`), an `if` and `else` that check on every branch, and a loop over an
  array literal, as pytest-given does.
- **`action-in-then`**: a `When` acts when its code holds a call, a `new`, an `await` or an element
  access, the counterpart of pytest-given's subscript. A ``When`…`.Then`…` `` acts always, and its
  `Then` is left out of the scan, as a `when_then`'s is. A `Then` folds the action in when a call
  sits in a checking call's arguments, callbacks included: ``expect(() => machine.buy()).toThrow()``
  under a `Then` belongs in a ``When`…`.Then`…` ``. If a `When` of the test cannot be read, the rule
  skips the test.
- **`unused-interpolation`** reads a substitution that is a bare name, or a bare name inside `fmt`
  or `literal`, whose expression the recorder records as that name. A phrase's test is a bare name
  too. Other expressions are skipped, as in pytest-given. A `.helper` text's `{name}` is out of
  scope: the runtime already ties it to a parameter, and an unused parameter is the compiler's to
  report.

The type checker does what `GIVEN011` does in step text, where a term ref is a property of the
glossary's handle and a misspelled term is a missing property. A handle generated from a Markdown
glossary keys each term by its canonical name, so two terms cannot collide as `GIVEN020` reports on
the other platforms. `GIVEN021` waits for [stories](2026-12-04-typescript-stories-design.md). The
type checker does not see into titles, which are plain strings to it, so
`@given-js/title-placeholder` and `@given-js/unknown-term` check them.

The `recommended` config also turns on `allowTaggedTemplates` for typescript-eslint's
`no-unused-expressions`, which otherwise reports every step written as a tagged template.

## Phases

1. **The runtime rules**, with the `lint` option and `GIVEN_LINT`, in Core's `lint/` and both
   reporters. The self-report runs with the lint on, as pytest-given's does.
2. **`@given-js/eslint-plugin`** with its `recommended` config. Its tests use ESLint's `RuleTester`,
   and a `coverage:eslint-plugin` gate holds it at 100%. This repository's ESLint config uses
   the `recommended` config, `test:packed` packs the plugin and lints an example with it, and the
   release workflow publishes it with the other packages, after the one-time setup
   [docs/releasing.md](../../releasing.md) gives a new package.

Each phase updates its page under `website/docs/` and the authoring and reviewing skills, whose
reviewing checklist gains the lint's findings.

## Risks

- **TypeScript 7.** typescript-eslint's support for the native compiler decides when the ESLint
  plugin can follow it.
- **Web-first checks in setup.** Playwright suites wait with a check, `await expect(page)
  .toHaveURL(…)` in a `Given`, which `check-outside-then` reports. It stays `warn`, as pytest-given
  left its guard tolerance until a suite shows the noise.
