---
title: Authoring API
---

# Authoring API

`@given-js/vitest` and `@given-js/playwright` both export the functions and types on this page.
`@given-js/playwright` also exports [`test`](../playwright.md#the-test-function). The
[plugin and the reporter](./plugin-options.mdx) are in `@given-js/vitest/plugin` and
`@given-js/playwright/reporter`.

## `Given`, `When`, `Then`

A step line: a tagged template (``#!ts Given`a printed receipt`;``) or a call with a plain string
(`#!ts When('I buy a coffee')`). Each returns nothing, so a function that narrates holds step lines of
its own. See [Scenarios & steps](../narration/scenarios.mdx) and
[Step text](../narration/step-text.md).

## `scenario(options?)`

Returns the runner's test options that make the test a scenario: `#!ts test('…', scenario(), () => …)`.
Spread them to combine with other options: `{ ...scenario(), timeout: 10_000 }`. Call it in each
test's own options: a `scenario()` that no test call takes, such as one bound to a variable, fails
its file.

| Option       | Type                 | Default |                                                                                                                           |
| ------------ | -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `tags`       | `string \| string[]` | `[]`    | The report's tags, one alone as a string; `/` nests them.                                                                 |
| `rows`       | `object[]`           | none    | Vitest only: the rows a `test.for` or `test.each` runs over, the same array: required there, and refused on a plain test. |
| `row`        | `object`             | none    | Playwright only: the row of a loop that this test runs.                                                                   |
| `groupCases` | `boolean`            | `true`  | Merge the cases of a parameter table into one scenario.                                                                   |

## `named(id, row)`

`#!ts named('case-id', row)` gives a row a case ID and returns the row. See
[Parameter tables](../narration/parameter-tables.mdx).

## `attach(label, content, { contentType })`

Attaches a string as text, a `Uint8Array`, `Buffer` or `ArrayBuffer` as an image, and anything else as
JSON, to the open step. `contentType: 'image/svg+xml'` says that a string or bytes hold an SVG. See
[Attachments](../narration/attachments.md).

## `fmt(value, format)` and `literal(value)`

`fmt` renders a number, a bigint or a `Date` in a substitution with `Intl` options or a function
`(value) => string`. `literal` shows a substitution's exact characters, quotes included. See
[Substitutions](../narration/step-text.md#substitutions).

## `glossary()`

Starts a code glossary, of which a suite has one. Each of its declarations declares a
term and returns its handle: `name`, then an optional `definition` and `{ avoid }`.

| Declaration                            | Declares                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `pg.term(name, definition?, options?)` | a term without a kind                                                                      |
| `pg.actor(…)`                          | an actor                                                                                   |
| `pg.workObject(…)`                     | a work object                                                                              |
| `pg.activity(…)`                       | an activity                                                                                |
| `pg.section(name)`                     | nothing itself: returns the same declarations, filing their terms under the section `name` |

See [Code glossary](../narration/glossary.md#code-glossary).

## `term(name, display?)`

A hand-written handle for the glossary term `name`, which reads as `display`, or as the name without
one; the generated module of a Markdown glossary holds two per term. A handle renders the term in a
substitution, `.l` lowercases it, `.s` gives its S-form, and calling it with any text, as in
`#!ts terms.person('people')`, gives another wording. See
[Term refs](../narration/glossary.md#term-refs).

## Types

`ScenarioOptions`, `StepTag`, `TermHandle`, `TermRef`, `TermOptions`, `CodeGlossary`,
`GlossarySection`, `Declare`, `Format`, `Formatted` and `Literal`.
