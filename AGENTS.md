# Agents

## Project overview

Given.js lets TypeScript and JavaScript test suites, under Vitest and Playwright Test, narrate scenarios the way
[pytest-given](https://github.com/nwilbert/pytest-given) suites do. It records steps, builds the
report itself and writes the report JSON that pytest-given's language-neutral schema defines.
Rendering, delta, citations and coverage stay in pytest-given, which reads that JSON.

The specs under [docs/specs/](docs/specs/) record why a feature was designed as it was, at the time
it was built. The code, its tests and this file say what holds now. What may come next is in
[TODO.md](TODO.md) and the specs under [docs/specs/proposed/](docs/specs/proposed/).

The design's first goal decides most API questions: **removing Given.js from a test is deleting
lines.** Steps are statements of their own, a scenario is an option on the runner's own `test`,
and no test logic depends on Given.js. A feature that would make a test return a value through
Given.js, move code into a callback or replace a runner function breaks that goal.

pytest-given is the reference for what crosses the language boundary: the concepts and their
names, how a scenario reads, what the report holds, the messages a user sees and how a spec
reads. When this file and the code leave such a question open, look at how pytest-given answers
it, and follow that unless JavaScript, TypeScript or the runner make it a poor fit. Its sources,
specs, tests and AGENTS.md are on [GitHub](https://github.com/nwilbert/pytest-given). Read a
local checkout instead if one is open alongside this one.

How the project is built, checked and documented (tooling, quality gates, the documentation
site) follows the JavaScript and TypeScript ecosystem instead: prefer the solution native to it,
even where its design differs from pytest-given's. pytest-given's setup is one input there, not
the default.

## Setup

```bash
pnpm install
pnpm --filter @given-js/playwright exec playwright install --only-shell chromium
```

The second command downloads the browser the coffee kiosk example runs in; each Playwright version
needs its own.

pnpm is pinned through `devEngines.packageManager` in `package.json`, and any installed pnpm switches
to that version itself (on Windows: `choco install pnpm`). Node.js 24 or later.

**Never prepend `cd <path> &&` to commands.** The working directory is already the project root.

## Quality gates

`pnpm check` runs the whole gate: `format:check`, `lint`, `typecheck`, `coverage:core`,
`coverage:vitest`, `coverage:playwright`, `test:packed`, `audit`. How much to run before a commit
depends on what it changes:

- **Code, or anything else the gate tests: `pnpm check`.** That includes configuration,
  dependencies, fixtures, examples and the Markdown the tests read: GLOSSARY.md, the skills, and the
  site's Getting started page.
- **Other prose alone: `pnpm format:check`.** That is TODO.md, this file, the changelog, a spec or
  another page of the site.

The coverage gates run every test `pnpm test` runs, so `check` runs no `pnpm test` of its own; a new
package gets a `coverage:<name>` gate, which is how its tests get into `pnpm check`. CI runs it on
Linux and Windows, on Node.js 24 and the current release, and adds what it leaves out:

- `test:packed` against the lowest Vitest and Playwright the peer ranges allow.
- `pnpm test:render`, which needs [uv](https://docs.astral.sh/uv/): a pinned pytest-given renders
  the golden reports and the committed self-report, which checks the rules its reader enforces
  beyond the schema.
- The self-report's check, which needs uv too (Self-report).

What the gates ask of a change:

- **Coverage.** `pnpm coverage:core`, `pnpm coverage:vitest` and `pnpm coverage:playwright` hold
  each package at 100% of statements, functions and lines from its own tests, and write an HTML
  report, `coverage/{core,vitest,playwright}/index.html`. Branches are not gated. A guard no input
  can reach is an `invariant(…)` (Core's `errors.ts`), not an ignore comment. The comments on
  `coverageGate` (`vitest.projects.ts`) and in `scripts/coverage-vitest.ts` say how each gate
  measures.
- **Subprocesses stay unmeasured**, such as the Vitest CLI runs of the e2e, projects and shard
  tests, so a line only they reach gets an in-process test. A Vitest run that a test starts in its
  own process is measured when the test hands it `nestedCoverage()`
  (`packages/vitest/test/nested-coverage.ts`), and the `given` command's tests call `givenCommand()`.
  The Playwright adapter's tests run its sources over fakes of Playwright's objects
  (`packages/playwright/test/fakes.ts`); its e2e tests run the real CLI, and prove the fakes right.
- `pnpm format` applies Prettier. Specs under `docs/specs/` are left to their hand wrapping.
- `pnpm lint` is typescript-eslint with its strict type-checked rules, so a floating promise is an
  error.
- `pnpm audit` is pnpm's own command, not a script: it checks every locked package against the
  npm registry's advisories and fails on any. A new advisory can fail an unchanged commit. Fix it
  by bumping the dependency, or for a transitive one with `pnpm audit --fix`, which writes an
  override into `pnpm-workspace.yaml`.

## Architecture

A pnpm workspace:

```
packages/core/     @given-js/core: steps, the tag, source reading, recorder, grouping,
                   glossary, slugs, report writer, the `given` command. Imports no test runner,
                   but reads both runners' source shapes, since source/ owns the parser:
                   Vitest's test.for rows (record/rows.ts) and Playwright's fixture
                   definitions (source/fixtures.ts).
packages/vitest/   @given-js/vitest: scenario, runner, reporter, Vite plugin. Depends on Core,
                   has Vitest as a peer dependency, re-exports Core's authoring API. Its skills/
                   holds the agent skills both adapters ship, which `pnpm install` links into
                   .claude/skills/, an agent skill directory since its .gitignore is committed
                   (`permissions` in pnpm-workspace.yaml approves them): edit them in skills/,
                   then run `pnpm skills:copy`.
packages/playwright/ @given-js/playwright: scenario, the test fixture and the reporter. Depends on
                   Core, has @playwright/test as a peer dependency, re-exports Core's authoring API.
                   Its skills/ is the copy `pnpm skills:copy` writes; a test fails until it does.
test/              What the tests of several packages share: running the examples, the report
                   validator, and the test of the packed packages.
examples/          Example suites as workspace packages, each with its golden report.json.
website/           The documentation site: a Docusaurus workspace of its own (Documentation).
```

Core's sources have a strict dependency direction, held by `packages/core/test/architecture.test.ts`:

```
(root)       what everything shares: errors, the schema's types, paths, strings, what an adapter
             hands Core (capture.ts), what the report was built from, which the lint reads back
             (origins.ts), how an image is named (images.ts), the worker's settings, the printer.
             Imports no folder.
markdown/    reading Markdown, and the rule against a span around a substitution: on the root only
source/      reading a test file's source at a call site: on the root only
glossary/    reading and declaring the glossary, resolving term refs: on markdown/ + source/
grouping/    a test.for's cases collapsed into one scenario: on markdown/ + glossary/
lint/        the narration lint's runtime rules over a built report: on markdown/ + glossary/
report/      building and writing the report and its images, and linting it: on grouping/ +
             glossary/ + source/ + markdown/ + lint/
record/      the steps, the images attached to them, the recorder, a case's row and a
             test.for's rows, which run in the workers: on markdown/ + glossary/ + source/
command/     the `given` command, which each adapter's bin runs: on glossary/ + report/
```

Every folder may import the root, and Core's two entry points re-export from all of them: `index.ts`
(`@given-js/core`) the authoring API each adapter's own entry point re-exports, `adapter.ts`
(`@given-js/core/adapter`) everything else the adapters use. Type-only imports count too. The test
also holds Core to importing no test runner, and the adapters to reaching Core only through its
entry points.

- **One `given` command.** Both adapters install a `given` bin, and a project may install both, so
  each bin runs Core's `givenCommand` and ships the same skills: whichever its package manager
  links behaves alike. What only a runner knows, the options only it takes and how to find and read
  its config, is the adapter's `command` entry, which Core imports from the
  bin's own adapter or resolves from the project for the other. Core's `ADAPTERS` keeps only what
  it needs before that import: the package, and how its configs' names start.

- **Settings across adapters.** A setting a user sets, which means the same in every adapter, is
  resolved in Core: the report's `output` and `formats`, which `GIVEN_OUTPUT` and `GIVEN_FORMATS`
  set for one run over the options, as pytest-given's flags beat its ini, and `PYTEST_GIVEN_COMMAND`.
  Core's steps take their settings through `configure(…)`. The locale and the lint's call sites,
  which both adapters hand their workers through the environment, go through Core's
  `setWorkerEnv(…)` and `workerEnv()`, so the variables are spelled once. What only one adapter
  carries (`GIVEN_BASE_RUNNER`, Vitest's `provide`) stays in the adapter.
- **Sources without a build.** Each package's `exports` has a `@given-js/source` condition pointing
  at its source in `src/`, such as `src/index.ts`. The root `tsconfig.json` (typecheck, editor,
  ESLint) and `vitest.config.ts` resolve through it, so tests and the type checker see the sources
  directly. `publishConfig`
  replaces `exports` on publish, so the condition never ships.
- **The build.** Each package's `tsconfig.build.json` emits `dist/` with declarations. `pnpm build`
  builds them in reference order with `tsc -b`. The packages ship `src/` too, for `dist/`'s source
  maps to point at: without it, Vitest warns about each one.
- **Tests** live in each package's `test/`, what the tests of several packages share in the root's
  `test/`, and run from the root config (`pnpm test`, or `pnpm test <path>` for some), which Node
  loads under the `@given-js/source` condition, so the self-report's plugin is the sources too:
  `pnpm exec vitest` would load the plugin from `dist/`. Fixture suites under `test/fixtures/` run
  in a Vitest of their own (`test/run-fixtures.ts`).
- **Golden reports.** `packages/vitest/test/e2e.test.ts` runs each example through the Vitest CLI,
  `packages/playwright/test/e2e.test.ts` the coffee kiosk through Playwright's, and each compares
  its report with the committed `report.json`. `UPDATE_GOLDEN=1 pnpm test` rewrites them; read the
  diff before committing. The kiosk's screenshots differ between platforms, so the comparison masks
  an image's hash, and an update rewrites a report only when something else differs too: after a
  change to the page's look alone, delete its images first.
- **The report schema.** `packages/core/schema/report-v1.schema.json` is a copy of the schema
  pytest-given publishes. `pnpm schema:types` generates the report's types from it into
  `src/schema.generated.ts`, and a test fails when that file is stale. The weekly `schema.yml`
  workflow runs `pnpm schema:drift`, which fails once pytest-given publishes a different schema:
  copy it over, regenerate, and fix what the type checker reports.
- **Packed packages.** `pnpm test:packed` (`test/packed.test.ts`) builds, packs the packages with
  `pnpm pack`, checks the tarballs with publint and attw, installs them into a project in the temp
  directory and runs the examples there against the same golden reports. It is the only test that
  sees `dist/` and `publishConfig`. `GIVEN_PACKED_VITEST=minimum` and
  `GIVEN_PACKED_PLAYWRIGHT=minimum` install the peer ranges' lower bounds instead.
- **Getting-started projects.** `test/getting-started/` holds a project per adapter whose files are
  the code of the docs' Getting started page, on that runner's tab, word for word. `test:packed` holds them
  to the pages and runs them against the tarballs; the release workflow runs them against the
  registry (`scripts/test-published.ts`).

## Self-report

Given.js's own tests are narrated with Given.js, as pytest-given's are. `pnpm self-report` writes
`report.json` and `report.md` into `self-report/`, and the docs build renders the JSON on the
Examples page.

- **Commit `self-report/` with every change to a narrated test or GLOSSARY.md.** CI's
  `self-report` job runs `pnpm self-report` and fails when `report.md` differs from the committed
  one; the Markdown holds no time, commit, duration or line, so only narration changes it. Its
  diff is how a commit shows what it changed in the narration. The JSON changes on every run
  (time, commit, durations) and is only checked through the Markdown written with it.
- **Commit the JSON only when its content changed**: read the Markdown's diff first. A run your
  change did not touch still rewrites the JSON's time, commit and durations; `git checkout` that
  noise. An unchanged Markdown does not prove the JSON is noise, since the glossary's terms and
  definitions never show in it.
- **The narration lint gates the self-report.** It runs with the lint on (`vitest.projects.ts`),
  and a lint error fails `pnpm self-report` and the CI job, so keep the narrated tests lint-clean.
  A step the lint mis-flags goes into that `lint` option's `ignore`, where an entry that no longer
  matches fails too. When an ignored `missing-phase` is justified is in the authoring skill's
  `references/lint.md`.
- **Delta reports.** On a pull request, the job also comments pytest-given's delta of the
  self-report against the base's, and keeps its HTML as the `self-report-delta` artifact.
- Steps name the terms of [GLOSSARY.md](GLOSSARY.md) through `gj`, from `glossary.generated.ts`,
  which the plugin regenerates on every run: commit it with the glossary. A term's rename updates
  the steps that name it in the same commit.
- **New or changed user-facing behavior needs a scenario, not only a test.** Narrate the test that
  best states the rule, one per rule; the edge cases around it stay plain. A step says what the
  test checks, in order: a `Then` before the assertions it states. Two gaps to check for: a rule
  the [CHANGELOG](CHANGELOG.md) announces that no scenario names, and a [GLOSSARY.md](GLOSSARY.md)
  row asserting behavior that no scenario shows.
- **Before merging changes to narrated tests, run the `given-js-reviewing` skill.**
- The tests that drive the worker's recorder, rows or settings themselves run without Given.js,
  in the `worker-state` project (`WORKER_STATE_TESTS` in `vitest.projects.ts`), and are never
  narrated: Given.js keeps that state on the worker's global object. A new test file of that kind
  joins the list.

## Documentation

The site at https://nwilbert.github.io/given-js/ is built with Docusaurus from `website/`, a pnpm
workspace of its own that `pnpm check` only checks the formatting of.
**Read [website/AGENTS.md](website/AGENTS.md) before changing the site or making a release**: it
says how to run the site, write its pages and cut a version of the docs.

- **A feature's commit updates its page** under `website/docs/`, as it updates its tests.
- **The skills are documentation with the same duty as the site**: an agent in a user's project
  reads them instead of the site, matched to the installed version. A change to the API or its
  rules updates the authoring skill's `references/` too, and no check catches prose that drifts
  between the site and a skill, so ask "does the skill need this too?" on every user-facing
  change. The reviewing skill restates the authoring skill's rules as rubrics: change one, change
  both.
- **One set of skills for both runners**, since a project may install both adapters. A skill states
  what both share; what only one runner has goes into the authoring skill's `references/vitest.md`
  or `references/playwright.md`, which an agent reads only under that runner. A one-line command
  alternative (`npx vitest run`, or `npx playwright test`) stays inline. The set ships in each
  adapter, not in Core: pnpm links the skills of a project's direct dependencies only.
- **The code on Getting started**, on each runner's tab, is a project's under
  `test/getting-started/`: change both together, or `test:packed` fails.
- **When the rendered report's look changes**, retake its screenshots, on the home page and the
  README, as website/AGENTS.md says.

## Releasing

The three packages share one version, which the adapters' dependency on Core pins exactly. The
`release.yml` workflow, dispatched by hand, stages them together through npm's trusted publishing,
with no token, and each goes live when its owner approves it on npm with the second factor. A
release is always rehearsed under npm's `next` tag first. **Follow
[docs/releasing.md](docs/releasing.md)**: the checklist, from the release commit to the checks after
publishing, what each job does, and the one-time setup a new package needs.

The tarballs come from `pnpm pack`, which writes the version into `workspace:*` and applies
`publishConfig`. Never run `npm publish` in a package's folder: it would ship both as they are.

## Dependencies

- Versions are pinned exactly, but for what users install: Core's npm `dependencies` are caret
  ranges, so that a fix reaches users without a release of ours, and the lockfile pins them for us.
  Vitest's version is in the `catalog:` of `pnpm-workspace.yaml`, since several packages need the
  same one.
- pnpm refuses a version published in the last 7 days (`minimumReleaseAge`, in both workspaces). Pin
  an older release instead, unless the new one fixes a vulnerability: then add its exact version to
  that workspace's `minimumReleaseAgeExclude`, which `test:packed` copies, and drop the entry once
  the release is 7 days old.
- TypeScript stays on 6.0 until typescript-eslint supports TypeScript 7. The code stays valid
  under 7 (`erasableSyntaxOnly`, no deprecated options), so the upgrade is a version bump.
- Every package a package's `src/` imports is declared in its own `package.json`. pnpm's
  strict `node_modules` catches the rest.
- The Vitest and Playwright peer ranges start at the lowest version CI proves
  (`GIVEN_PACKED_VITEST=minimum`, `GIVEN_PACKED_PLAYWRIGHT=minimum`). Raise a lower bound when the code
  starts using a newer API of that runner.
- The `compat.yml` workflow runs the type checker and every test against the newest Vitest,
  Playwright, markdown-it and oxc-parser our ranges allow, on Linux and Windows, weekly and before a
  release. A failed run means a release users can already install breaks Given.js: fix the code, or
  cap the range, and release. `pnpm compat:update` makes the same update in a checkout to throw
  away. The lowest versions stay in CI, since only a change of ours breaks them.
- `@types/node` stays at the oldest supported Node.js.
- pytest-given is pinned in `packages/core/pytest-given/pytest-given.py`, a script Core ships with
  its lock, `pytest-given.py.lock`: users and our scripts run that one, every package checked
  against its hash. After changing the pin, run
  `uv lock --script packages/core/pytest-given/pytest-given.py`, with `--upgrade` to update
  pytest-given's own dependencies too. The script's `exclude-newer` keeps out a dependency
  released in the last 7 days, the delay the docs give for running the latest pytest-given too; the
  two weeks below are for npm packages. Its relative form is why the docs ask for uv 0.10 or later.
- GitHub Actions are pinned to commit SHAs with the version in a comment. Move both together. The
  repository enforces the pin and runs only GitHub's own actions, `pnpm/action-setup` and
  `astral-sh/setup-uv`, so any other action needs adding there first (docs/releasing.md). CI's
  uv and Node.js 24 are pinned in `.tool-versions`, which the `setup-uv` and `setup-node` steps
  read: its comments say how to move them. The `check` matrix's `current` Node.js floats on purpose.
- pnpm checks the pnpm it switches to against the hash `pnpm-lock.yaml` holds. In CI, `version: 12`
  keeps `pnpm/action-setup` on the pnpm it bundles, so that the switch is pnpm's own: with the exact
  version, or a `packageManager` field, the action would download it past the lockfile. No
  job caches pnpm's store: `setup-node` would ask the bundled pnpm for its path, which fails on a
  newer setting in `pnpm-workspace.yaml`, and an install takes seconds without it.
- Updates are made by hand, as part of development. `pnpm deps:outdated` (`scripts/outdated.ts`)
  lists every npm package, pnpm, GitHub Action, Node.js, uv and pytest-given pin with a newer release,
  and what upgrading pytest-given's lock would change, which needs uv. A package held back on
  purpose is in its `HELD_BACK`: change that range with the rule above that holds it.
- The `audit.yml` workflow runs `pnpm audit` on both workspaces and `uv audit` on pytest-given's lock
  every night. Before it publishes, the release workflow runs `pnpm audit` on the root workspace,
  through `pnpm check`, and the same `uv audit`. A failed run is the alert about a new advisory.
  Fix one in the lock with `uv lock --upgrade-package <name>`, and release: users get it only with
  a new Core.
- What the published packages depend on reaches every user: move the range of a package's npm
  `dependencies`, and the version the lockfile holds, only to a release at least two weeks old, so
  a compromised one is found and pulled before it lands. Start the range at the locked version, so
  the tests prove its lower end; `test:packed`, which has no lockfile, installs the newest version
  in it that is 7 days old.

## Conventions

- ESM only. Relative imports name the `.ts` file (`./step.ts`). `tsc` rewrites them to `.js`.
- Erasable syntax only: no `enum`, `namespace` or constructor parameter properties, so Node's
  type stripping can run any file.
- Avoid `any`. Use precise types, generics and named type aliases for domain shapes.
- Use the canonical vocabulary from [GLOSSARY.md](GLOSSARY.md) in prose as well as code (`term ref`,
  `parameter table`, `case ID`). A concept that crosses the language boundary keeps
  pytest-given's name, and its [GLOSSARY.md](https://github.com/nwilbert/pytest-given/blob/main/GLOSSARY.md)
  stays the authority on what it means. Rename or repurpose a term → update GLOSSARY.md in the
  same commit.
- pytest-given stays the authority on the report schema and on grouping's rules
  ([Per-case columns](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md)).
  Where Given.js and pytest-given disagree, Given.js is the one to fix.
- A message starts with what went wrong, never with `Given.js:`: a `GivenError`'s type names it, as
  pytest-given's `PytestGivenError` does, and a warning's `GivenJsWarning`. Where the adapter prints
  a bare message, to a logger or the terminal, `prefixed(…)` adds the name.
- **Don't chase extreme corner cases when handling them costs disproportionate complexity.** This holds
  for code and for review findings alike: a finding can be real and still not worth fixing.
  - Always handle what, in ordinary use, breaks a correct test, loses the report or makes it wrong.
  - For anything rarer, weigh the branches, state and tests it adds against how often someone would
    hit it and what it would cost them. An error from JavaScript or the runner, or a documented
    workaround, is often enough.
  - A guard against an authoring mistake has to be cheap, catch a mistake people really make, and
    never fail a correct test.
  - Before dropping a guard, compare with the last release: a step or a scenario missing from the
    report there is a regression, not a corner case.
- **Doc comments only for what the code cannot say**: a non-obvious invariant, a constraint that
  makes the shape necessary, a trap for the next reader. A line or two at most.
- Step-down rule: callers before callees, exported before internal. Read each file top-down.
- TDD: write tests first.
- Cross-platform: everything passes on native Windows, macOS, Linux and WSL. Never hardcode a path
  separator. Paths stored in a report are POSIX and relative to the project root.
- Commit messages: single line, no co-author trailers. A leading scope such as `docs:`, `core:` or
  `AGENTS.md:` is fine when it adds information.
- Keep commits coherent: one logical change each, with its tests. Never split "do X", "tests for
  X" and "review fixup for X" into separate commits: squash them before pushing. Never bundle
  unrelated changes either.
- **A user-facing change adds its `CHANGELOG.md` entry in the same commit**, under
  `## [Unreleased]`, in the fitting Keep a Changelog category, each category at most once per
  version. User-facing means what a user of the published packages meets: the API, options and
  environment variables, the `given` command, the report, lint rules, messages and the bundled
  skills. Refactors, tests, CI and contributor docs get no entry.
- **One sentence per changelog entry**, written for someone upgrading: name the option, command or
  surface and say what changed, with no rationale, measurements or before-and-after detail. Only a
  breaking change earns more: the migration it needs. When in doubt, the shorter entry is right.
- New specs land under `docs/specs/proposed/`. When a spec's implementation lands, `git mv` it up
  one level into `docs/specs/` in the same commit and fix its relative links.
- Specs link into pytest-given by GitHub URL on its `main`
  (`https://github.com/nwilbert/pytest-given/blob/main/docs/specs/…`). pytest-given 0.7.0 is the
  first release that reads Given.js's reports (report schema v1), and 0.8.0 the first that reads one
  holding an image.
