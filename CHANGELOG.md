# Changelog

All notable changes to Given.js are documented here. Its three packages, `@given-js/core`,
`@given-js/vitest` and `@given-js/playwright`, are released together under one version.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The release workflow reads the section matching the packages' version and uses it as the GitHub
Release body, so each version needs a heading of the form `## [x.y.z] - YYYY-MM-DD`.

## [Unreleased]

### Added

- The narration lint, turned on by the `lint` option or `GIVEN_LINT`, checks a run's report and
  glossary with pytest-given's runtime rules, `missing-phase`, `tag-shadows-term`, `avoided-word`,
  `unresolved-definition-ref` and `dead-term`.
- `@given-js/vitest` and `@given-js/playwright` export the types `Format`, what `fmt(…)` takes as its
  format, and `Declare`, a function that declares a code glossary's term.
- `scenario({ tags })` takes a single string as well as a list.
- `attach` takes a PNG, JPEG, GIF or WebP image as bytes, and an SVG with
  `{ contentType: 'image/svg+xml' }`, which the report keeps in `report.json.attachments/` beside
  `report.json`, and which pytest-given 0.8.0 and later render.

### Changed

- The `given-js-authoring` skill keeps what only Vitest has in `references/vitest.md`, beside
  `references/playwright.md`, and says that scenarios cannot run concurrently under Vitest.
- `@given-js/core` exports only the authoring API that the adapters re-export, and what the
  adapters use moves to `@given-js/core/adapter`.
- A `scenario()` that no test call takes among its options, such as one bound to a variable that
  several tests share, fails its file, naming its line.
- Given.js runs its locked pytest-given from wheels only, so on a platform without a wheel for one
  of its dependencies, uv stops with an error instead of building it.
- An unknown format in `GIVEN_FORMATS` is a warning that names it.
- **Breaking.** The `given` command runs pytest-given 0.8.0, whose `delta` writes
  `given-report/delta.json` instead of `given-report/delta-data.json`: update scripts that name the
  old path.
- **Breaking.** The module generated from a Markdown glossary exports `terms` instead of `Pg`, with two
  handles for each term that read as their keys are written, `terms.cancellationPolicy` and
  `terms.CancellationPolicy`: set `handle: 'Pg'` to keep the name, and replace
  `Pg['Cancellation Policy']` with `Pg.CancellationPolicy`, and with `Pg.cancellationPolicy` where `.l`
  followed.
- **Breaking.** A scenario title names a glossary term through its handle in a template literal,
  `` `A ${terms.guest} books` ``, and the tokens `{@Term}`, `{name:a|b}`, `{{` and `}}` are plain text:
  replace `{@Term}` with the handle, whose scenario's ID and slug then read as the title does, and
  reword a Vitest title that worded a Boolean.
- **Breaking.** ``When`…`.Then`…`;`` is gone, and with it the type `ThenChain` and `StepTag`'s type
  argument: write ``When`…`;`` and ``Then`…`;`` as two lines before the check, whose `then` the report
  now shows when the check fails too.
- **Breaking.** `Given.helper`, `When.helper` and `Then.helper` are gone, and a report's steps no longer
  nest: write the step line inside the function, with `${amount}` in place of `{amount}`, delete the
  line that stood before its call, and under Playwright wrap the function's actions in Playwright's
  `test.step` where its report should group them.
- **Breaking.** `cases(…)` is gone: name a `test.for`'s rows and pass them to `scenario({ rows })` too, as in
  `test.for(payments)('…', scenario({ rows: payments }), …)`.
- **Breaking.** `pg.term('foo')` declares a term without a kind, on a code glossary or a section, in place
  of `pg('foo')`.
- **Breaking.** A concurrent scenario always fails the run under Vitest, also when no other test runs
  beside it: set `concurrent: false` on it, and on the `describe` blocks around it.
- **Breaking.** A step in an `aroundEach` hook fails the test, instead of a warning: narrate it in a
  `beforeEach` hook.
- `term` takes how the handle reads as a second argument.
- `attach` refuses a promise, a `Blob` and an `ArrayBuffer` that holds no image, which it stored as
  `{}`.
- The report names JavaScript without an ECMAScript edition.
- A failure's stack frame in a file outside the project shows its source line only for a JavaScript or
  TypeScript file.

### Fixed

- A Markdown glossary's avoid entry that is only a note, such as `(legacy screens only)`, fails the
  run, as a code glossary's already did.
- The refusal of a term ref without a configured glossary names the `glossary` option, which both
  adapters take, instead of the Vitest plugin's `given(…)`.
- A repeated scenario title or case ID takes the first ` (n)` that no other scenario of the block, or
  case of the scenario, has.
- A case that fails in a Playwright hook before the hook's step no longer keeps the whole report from
  being written.
- A scenario whose `expect.soft` failed in a Playwright hook or fixture keeps the steps of the worker
  fixtures it uses.
- Under Vitest, a scenario whose body passed has the status `error`, not `failed` or `xfailed`, when an
  `expect.soft` failed in a hook or fixture before it, or its teardown failed under `test.fails`.
- A scenario with a parameter table of which no case passed shows the steps of a case whose setup
  passed, where there is one.
- A step line's text or a term handle's reading that is no string fails the run, instead of leaving the
  step without it.
- `scenario({ tags })` refuses tags that are no strings.
- A row key that starts with `derived:` or `attachment:` fails the run, unless each case is a
  scenario of its own.

## [0.1.0] - 2026-12-19

The first release. Given.js narrates Vitest and Playwright Test suites the way
[pytest-given](https://github.com/nwilbert/pytest-given) narrates pytest's, and writes the report
JSON that pytest-given 0.7.0 and later render.

### Added

- `@given-js/vitest`: `scenario()` on Vitest's own `test`, the runner, the reporter and the Vite
  plugin that configures them.
- `@given-js/playwright`: `scenario()` on a `test` that is Playwright Test's own with one automatic
  fixture added, and the reporter.
- `Given`, `When` and `Then` steps as statements of their own, with typed values in the step text,
  and shared `Given` steps from `beforeEach` hooks, and under Vitest from `beforeAll` hooks.
- Parameter tables: a `test.for` (Vitest) or a loop of tests (Playwright) narrated with `cases(…)`
  becomes one scenario with a table of its cases.
- Term refs resolved against a Markdown glossary, with a typed module of term handles generated from
  it, or against a glossary declared in code.
- Reports merged across shards and, under Playwright, projects.
- The `given` command: `report`, `citations` and `delta` run the pytest-given release Given.js was
  tested with, locked by version and hash, `glossary` writes the term handles' module, and
  `skills install` installs the bundled agent skills.
- Agent skills for authoring, reviewing, navigating, citing and building delta reports.

[Unreleased]: https://github.com/nwilbert/given-js/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/nwilbert/given-js/releases/tag/v0.1.0
