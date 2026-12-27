---
title: Authoring API
---

# Authoring API

`@given-js/vitest` exports what a test uses; `@given-js/vitest/plugin` exports the
[plugin](./plugin-options.md). `@given-js/playwright` exports the same, less `cases` and with `test`;
its `scenario()` also takes a `row`. See [Playwright](../playwright.md).

## `Given`, `When`, `Then`

A step line: a tagged template (``#!ts Given`a printed receipt`;``) or a call with a plain string
(`#!ts When('I buy a coffee')`). Each returns nothing a test reads, except `When`, whose result offers
`.Then`. See [Scenarios & steps](../narration/scenarios.md) and
[Step text](../narration/step-text.md).

- ``#!ts When`…`.Then`…`;`` records a sibling `then` once the `when` closes without an error. See
  [Expected errors](../narration/scenarios.md#expected-errors).
- `Given.helper(text, fn)`, `When.helper(text, fn)` and `Then.helper(text, fn)` return `fn`
  wrapped, so each call records a step; `{name}` in `text` names a parameter of `fn`. See
  [On helper functions](../narration/scenarios.md#on-helper-functions).

## `scenario(options?)`

Returns Vitest test options that make the test a scenario: `#!ts test('…', scenario(), () => …)`.
Spread them to combine with other options: `{ ...scenario(), timeout: 10_000 }`. Call it in each
test's own options: a `scenario()` that no test call takes, such as one bound to a variable, fails
its file.

| Option       | Type       | Default |                                                                                     |
| ------------ | ---------- | ------- | ----------------------------------------------------------------------------------- |
| `tags`       | `string[]` | `[]`    | The report's tags; `/` nests them.                                                  |
| `groupCases` | `boolean`  | `true`  | On a `test.for` scenario: merge its cases into one scenario with a parameter table. |

## `cases(rows)` and `named(id, row)`

`cases(rows)` hands a `test.for`'s rows to its `scenario()` and returns them unchanged.
`#!ts named('case-id', row)` gives a row a case ID and returns the row. See
[Parameter tables](../narration/parameter-tables.md).

## `attach(label, content, { contentType })`

Attaches a string as text, a `Uint8Array`, `Buffer` or `ArrayBuffer` as an image, and anything else as
JSON, to the open step. `contentType: 'image/svg+xml'` says that a string or bytes hold an SVG. See
[Attachments](../narration/attachments.md).

## `fmt(value, format)` and `literal(value)`

`fmt` renders a number, a bigint or a `Date` in a substitution with `Intl` options or a function
`(value) => string`. `literal` shows a substitution's exact characters, quotes included. See
[Substitutions](../narration/step-text.md#substitutions).

## `glossary()`

Starts a code glossary, of which a suite has one. Calling it, or one of its declarations, declares a
term and returns its handle: `name`, then an optional `definition` and `{ avoid }`.

| Declaration                       | Declares                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `pg(name, definition?, options?)` | a term without a kind                                                                      |
| `pg.actor(…)`                     | an actor                                                                                   |
| `pg.workObject(…)`                | a work object                                                                              |
| `pg.activity(…)`                  | an activity                                                                                |
| `pg.section(name)`                | nothing itself: returns the same declarations, filing their terms under the section `name` |

See [Code glossary](../narration/glossary.md#code-glossary).

## `term(name, display?)`

A hand-written handle for the glossary term `name`, which reads as `display`, or as the name without
one; the generated module of a Markdown glossary holds two per term. A handle renders the term in a
substitution, `.l` lowercases it, `.s` gives its S-form, and calling it with any text, as in
`#!ts terms.person('people')`, gives another wording. See
[Term refs](../narration/glossary.md#term-refs).

## Types

`ScenarioOptions`, `StepTag`, `ThenChain`, `TermHandle`, `TermRef`, `TermOptions`, `CodeGlossary`,
`GlossarySection`, `Declare`, `Format`, `Formatted` and `Literal`.
