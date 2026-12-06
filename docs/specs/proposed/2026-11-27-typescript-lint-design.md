# TypeScript Narration Lint — Design Spec

## Goal

Bring pytest-given's narration lint to the [TypeScript integration](../2026-11-22-typescript-integration-design.md),
after its first phases: the runtime rules in the reporter, which read the built report, and the
rules that read a step's code as an ESLint plugin. It was part of the integration's design
and moved here so the integration can land without it. Its ESLint rules read `@given-js/<rule>`,
as ESLint names a scoped plugin's rules.

## Rules

The lint has two halves, as in pytest-given.

**The runtime rules** read the built report and run in the reporter: `missing-phase`,
`tag-shadows-term`, `avoided-word`, `unresolved-definition-ref` and the opt-in `dead-term`, with
pytest-given's names, defaults and messages in TypeScript spellings. They are configured through
the adapter's `lint` option (`rules`, `ignore`), which mirrors the `given_lint_*` settings, and an
`ignore` entry that matches nothing is a `stale-ignore` finding. Findings print in a summary at the
end of the run. An `error` finding fails the run, after the report is written, as pytest-given's
`--given-lint` does.

A finding points at a step's call site, which source reading already finds, so the recorder keeps
it with each step while the lint is on, as pytest-given keeps `CapturedStep.source`.

**The rules that read a step's code** become rules in `@given-js/eslint-plugin`, built on
typescript-eslint so they see types, with a `recommended` config. ESLint names rules, so each takes
the Python rule's name where one exists, and the table gives the matching .NET and JVM id.
`// eslint-disable-next-line @given-js/conditional-check` silences a rule, replacing
`given_lint_ignore` for these rules.

A step's *code* is what the integration's step lines leave implicit: the statements after a
step's line, up to the next step's line in the same block or the end of the block. A
`When.helper` step's code is the body of the function it wraps.

| Rule | .NET/JVM id | Severity | Rule |
|---|---|---|---|
| `@given-js/phase-in-setup` | `GIVEN002` | error | A `When` or `Then` step in `beforeEach`, `beforeAll` or a fixture. |
| `@given-js/phase-nesting` | `GIVEN003` | error | A step of one phase in the function a `.helper` of another phase wraps. |
| `@given-js/title-placeholder` | `GIVEN010` | error | A `$name` in a `test.for` scenario's title naming no row key, a `{name}` in a `.helper` text naming no parameter, or a malformed brace token in either. |
| `@given-js/unknown-term` | `GIVEN011` | error | A title's or a `.helper` text's term token naming no glossary term. |
| `@given-js/untagged-template` | | error | A template literal passed to a step as an argument, ``When(`I pay ${euros}`)``, which is a plain string. |
| `@given-js/dynamic-step-text` | `GIVEN013` | warn | A step called with a string built at run time. |
| `@given-js/non-boolean-phrase` | | error | A phrase whose test is not typed `boolean`. |
| `@given-js/empty-step` | `GIVEN101` | error | A step whose code has no statement that does anything, or, for `When` and `Then`, only an `attach` call. |
| `@given-js/then-without-check` | `GIVEN102` | error | A `Then` with no checking call. |
| `@given-js/conditional-check` | `GIVEN103` | warn | A `Then` whose checks all sit under an `if`, a loop, a `switch` or a `catch`. |
| `@given-js/check-outside-then` | `GIVEN104` | warn | A checking call in a `Given`'s or `When`'s code, a ``When`…`.Then`…` `` step's code excepted. |
| `@given-js/action-in-then` | `GIVEN105` | warn | No `When` performs an action, and a `Then` folds it into its check. |
| `@given-js/unused-interpolation` | `GIVEN106` | warn | A substitution naming a local or parameter the step's code never uses. |

A *checking call* is a call to `expect` or `expect.soft` with a matcher, a call on `assert` (Node's
`node:assert`, chai), or a call whose name starts with `assert`, `verify` or `should`. A rule
option extends the list.

The type checker does what `GIVEN020` and `GIVEN021` do on the other platforms, and `GIVEN011`
in step text and pins: a misspelled term or sentence is a missing property. It does not see into
titles, which are plain strings to it, so `@given-js/title-placeholder` and
`@given-js/unknown-term` check them.

The `recommended` config also turns on `allowTaggedTemplates` for typescript-eslint's
`no-unused-expressions`, which otherwise reports every step written as a tagged template.

The ESLint plugin also takes over what the integration leaves to run time or to nothing:

- `@given-js/phase-in-setup` reports at build what the runtime check refuses when the setup runs.
- `@given-js/non-boolean-phrase` reports a phrase whose test the type checker does not type as
  `boolean`.

## Phases

1. The runtime rules in the reporter, with the `lint` option.
2. `@given-js/eslint-plugin` with its `recommended` config. Its tests use ESLint's `RuleTester`.

## Risks

- **TypeScript 7.** typescript-eslint's support for the native compiler decides when the ESLint
  plugin can follow it.
