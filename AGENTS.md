# Agents

## Project overview

Given.js lets TypeScript and JavaScript test suites narrate scenarios the way
[pytest-given](https://github.com/nwilbert/pytest-given) suites do. It records steps, builds the
report itself and writes the report JSON that pytest-given's language-neutral schema defines.
Rendering, delta, citations and coverage stay in pytest-given, which reads that JSON.

The design is [docs/specs/2026-11-22-typescript-integration-design.md](docs/specs/2026-11-22-typescript-integration-design.md).
Read it before changing anything. Its phases are done; what comes next is in its Open questions and
in the specs under [docs/specs/proposed/](docs/specs/proposed/).

The design's first goal decides most API questions: **removing Given.js from a test is deleting
lines.** Steps are statements of their own, a scenario is an option on the runner's own `test`,
and no test logic depends on Given.js. A feature that would make a test return a value through
Given.js, move code into a callback or replace a runner function breaks that goal.

pytest-given is the reference for what crosses the language boundary: the concepts and their
names, how a scenario reads, what the report holds, the messages a user sees and how a spec
reads. When this file and the specs leave such a question open, look at how pytest-given answers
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
```

pnpm is pinned through `packageManager` in `package.json`, and any installed pnpm switches to that
version itself (on Windows: `choco install pnpm`). Node.js 24 or later.

**Never prepend `cd <path> &&` to commands.** The working directory is already the project root.

## Quality gates

`pnpm check` runs the whole gate: `format:check`, `lint`, `typecheck`, `coverage:core`,
`coverage:adapter`, `test:packed`, `audit`. **Run it before every commit.** The two coverage
gates run every test `pnpm test` runs, so `check` runs no `pnpm test` of its own; a new package
gets a `coverage:<name>` gate, which is how its tests get into `pnpm check`. CI runs it on Linux
and Windows, on Node.js 24 and the current release, and runs `test:packed` once more against the
lowest Vitest the peer range allows. A third CI job runs `pnpm test:render`: a pinned pytest-given renders each example's golden report,
and the committed self-report, which checks the rules its reader enforces beyond the schema. A
fourth regenerates the self-report and fails when its committed Markdown differs (Self-report).
Both need [uv](https://docs.astral.sh/uv/), so they stay out of `pnpm check`.

- Both coverage gates build first, and run the plugin and the narration from `dist/`
  (`narrationFromDist()` in `vitest.projects.ts`), so a line counts only when a test reaches it,
  never when the self-report's runner or steps do.

- `pnpm coverage:core` holds Core at 100% of statements, functions and lines, from Core's own
  tests (`vitest.core.config.ts`), as pytest-given's `--fail-under 100` holds its lines. Branches
  are not gated, as pytest-given gates none: many a missed one is the `?? ''` that
  `noUncheckedIndexedAccess` demands where no index can miss, and some arms run only from `dist/`.
  A guard no input can reach is an `invariant(…)` (Core's `errors.ts`), the
  counterpart of Python's `assert`, not an ignore comment.
- `pnpm coverage:adapter` holds the adapter at the same 100%, from the adapter's tests
  (`vitest.adapter.config.ts`, without the packed test). The runner and much of the reporter run
  only in the Vitest runs a test starts in its own process, so `scripts/coverage-adapter.ts`
  merges their coverage in: a test hands such a run `nestedCoverage()`
  (`packages/vitest/test/nested-coverage.ts`). Subprocesses stay unmeasured, the Vitest CLI runs of
  the e2e, projects and shard tests, so a line only they reach gets an in-process test. The `given`
  command's tests call its `main()` in-process, as pytest-given's do; the packed test runs its bin.
- Both gates write an HTML report, `coverage/core/index.html` and `coverage/adapter/index.html`.
  There is no coverage run of the whole suite: it would not see the Vitest runs a test starts, and
  a nested run that inlines Core loads a second copy of it into the worker, whose coverage V8
  merges with the first by file.
- `pnpm format` applies Prettier. Specs under `docs/specs/` are left to their hand wrapping.
- `pnpm lint` is typescript-eslint with its strict type-checked rules, so a floating promise is an
  error.
- `pnpm audit` is pnpm's own command, not a script: it checks every locked package against the
  npm registry's advisories and fails on any. A new advisory can fail an unchanged commit. Fix it
  by bumping the dependency, or for a transitive one with `pnpm audit --fix`, which writes an
  override into `pnpm-workspace.yaml`.

## Architecture

A pnpm workspace with one package per box of the spec's architecture:

```
packages/core/     @given-js/core: steps, the tag, source reading, recorder, grouping,
                   glossary, slugs, report writer. Imports no test runner.
packages/vitest/   @given-js/vitest: scenario, runner, reporter, Vite plugin, the `given`
                   command. Depends on Core, has Vitest as a peer dependency, re-exports
                   Core's authoring API. Its skills/ holds the agent skills it ships, which
                   `pnpm install` links into .claude/skills/: edit them in skills/.
examples/          Example suites as workspace packages, each with its golden report.json.
website/           The documentation site: a Docusaurus workspace of its own (Documentation).
```

Core's sources have a strict dependency direction, held by `packages/core/test/architecture.test.ts`:

```
(root)       what everything shares: errors, the schema's types, paths, what an adapter
             hands Core (capture.ts), the worker's settings, the printer. Imports no folder.
markdown/    reading Markdown, and the rule against a span around a substitution: on the root only
source/      reading a test file's source at a call site: on the root only
glossary/    reading and declaring the glossary, resolving term refs: on markdown/ + source/
grouping/    a test.for's cases collapsed into one scenario: on markdown/ + glossary/
report/      building and writing the report: on grouping/ + glossary/ + source/ + markdown/
record/      the steps, the recorder and cases(…), which run in the workers: on markdown/ +
             glossary/ + source/
```

Every folder may import the root, and `index.ts` re-exports from all of them. Type-only imports
count too. The test also holds Core to importing no test runner, and the adapter to reaching Core
only through `@given-js/core`.

- **Settings across adapters.** A setting a user sets, which means the same in every adapter, is
  resolved in Core: the report's `output` and `formats` with their `GIVEN_OUTPUT` and
  `GIVEN_FORMATS` fallbacks, and `GIVEN_REPORT_COMMAND`. How an adapter carries settings to its own
  workers (`GIVEN_LOCALE`, `GIVEN_BASE_RUNNER`, Vitest's `provide`) stays in the adapter, and Core's
  steps take them through `configure(…)`.
- **Sources without a build.** Each package's `exports` has a `@given-js/source` condition pointing
  at `src/index.ts`. The root `tsconfig.json` (typecheck, editor, ESLint) and `vitest.config.ts`
  resolve through it, so tests and the type checker see the sources directly. `publishConfig`
  replaces `exports` on publish, so the condition never ships.
- **The build.** Each package's `tsconfig.build.json` emits `dist/` with declarations. `pnpm build`
  builds them in reference order with `tsc -b`.
- **Tests** live in each package's `test/` and run from the root config (`pnpm test`, or
  `pnpm test <path>` for some), which Node loads under the `@given-js/source` condition, so the
  self-report's plugin is the sources too: `pnpm exec vitest` would load the plugin from `dist/`.
  Fixture suites under `test/fixtures/` run in a Vitest of their own (`test/run-fixtures.ts`).
- **Golden reports.** `packages/vitest/test/e2e.test.ts` runs each example through the Vitest CLI
  and compares its report with the committed `report.json`. `UPDATE_GOLDEN=1 pnpm test` rewrites
  them; read the diff before committing.
- **The report schema.** `packages/core/schema/report-v1.schema.json` is a copy of the schema
  pytest-given publishes. `pnpm schema:types` generates the report's types from it into
  `src/schema.generated.ts`, and a test fails when that file is stale. The weekly `schema.yml`
  workflow runs `pnpm schema:drift`, which fails once pytest-given publishes a different schema:
  copy it over, regenerate, and fix what the type checker reports.
- **Packed packages.** `pnpm test:packed` builds, packs both packages with `pnpm pack`, checks the
  tarballs with publint and attw, installs them into a project in the temp directory and runs the
  examples there against the same golden reports. It is the only test that sees `dist/` and
  `publishConfig`. `GIVEN_PACKED_VITEST=minimum` installs the peer range's lower bound instead.

## Self-report

Given.js's own tests are narrated with Given.js, as pytest-given's are
([spec](docs/specs/2026-12-06-self-report-design.md)). `pnpm self-report` writes `report.json`
and `report.md` into `self-report/`, and the docs build renders the JSON on the Examples page.

- **Commit `self-report/` with every change to a narrated test or GLOSSARY.md.** CI's
  `self-report` job runs `pnpm self-report` and fails when `report.md` differs from the committed
  one; the Markdown holds no time, commit, duration or line, so only narration changes it. Its
  diff is how a commit shows what it changed in the narration. The JSON changes on every run
  (time, commit, durations) and is only checked through the Markdown written with it.
- **Delta reports.** On a pull request, the job builds pytest-given's delta of the self-report
  committed on the base against the one it regenerated: its counts land on the run summary and in
  a comment on the pull request, which the `delta-comment` job edits on every push, and its HTML
  is the `self-report-delta` artifact.
- Steps name the terms of [GLOSSARY.md](GLOSSARY.md) through `Gj`, from `glossary.generated.ts`,
  which the plugin regenerates on every run: commit it with the glossary. A term's rename updates
  the steps that name it in the same commit.
- **New or changed user-facing behavior needs a scenario, not only a test.** Narrate the test that
  best states the rule, one per rule; the edge cases around it stay plain. A step says what the
  test checks, in order: a `Then` before the assertions it states.
- The tests that drive the worker's recorder, rows or settings themselves run without Given.js,
  in the `worker-state` project (`WORKER_STATE_TESTS` in `vitest.projects.ts`), and are never
  narrated: Given.js keeps that state on the worker's global object. A new test file of that kind
  joins the list.

## Documentation

The site at https://nwilbert.github.io/given-js/ is built with Docusaurus from `website/`. Its
design is [docs/specs/2026-12-06-documentation-site-design.md](docs/specs/2026-12-06-documentation-site-design.md).

- **A workspace of its own.** `website/pnpm-workspace.yaml` makes `website/` a pnpm workspace with
  its own lockfile, so the root workspace, `pnpm check` and its `pnpm audit` never see the site's
  dependencies. Run its commands with `pnpm --dir website <command>` (`install`, `start`, `build`,
  `typecheck`, `audit`). The `docs.yml` workflow typechecks, audits and builds it on every push
  and pull request, and deploys it from `main` to GitHub Pages. ESLint ignores `website/`;
  Prettier formats it.
- **Pages are Markdown** under `website/docs/`, read as CommonMark (`markdown.format: 'detect'`), so
  `<` and `{` in prose can't break the build. A page becomes `.mdx` only when it needs a component.
  Inline code that is a statement or an expression starts with `#!ts ` (or `#!py `), as in
  ``#!ts When`I pay ${euros} €`;``, and is highlighted like a code block
  (`website/src/theme/CodeInline.tsx`); a bare name, a signature and a heading's code stay plain.
  Broken links fail the build; links to GitHub and pytest-given's site are not checked.
- **A feature's commit updates its page**, as it updates its tests.
- **Given.js documents what it does** and links to pytest-given's pages for reading reports, delta
  reports and citations, on its `latest` docs. Links into this repository are absolute GitHub URLs
  on `main`.
- **Example reports.** `node scripts/render-examples.ts --html website/static/examples` runs each
  example and renders its report for the unversioned examples page, since a golden report holds
  placeholders for the time, the commit, durations and versions. The docs build runs it, and the
  output is gitignored. Until it
  has run, the report links 404 under `start`. Under `docusaurus serve` they redirect off the base
  URL, a quirk of its local server only: GitHub Pages serves the files.
- **The report screenshot.** `website/static/img/report-screenshot-{light,dark}.png`, on the home
  page and the README, are captured by hand as pytest-given's are: the Hotel booking example's rendered report at
  a 1120×588 viewport and device scale 2, with _Cancelling a paid booking refunds it and notifies
  the guest_ expanded, once per setting of the report's theme switch. Retake both when the
  report's look changes. The favicon is pytest-given's report logo, copied from its
  `src/pytest_given/report/templates/logo.svg`.
- **Versions.** Until the first release the site has one version, labelled Next, with neither a
  version dropdown nor a banner. The first release adds the dropdown to the navbar
  (`website/docusaurus.config.ts` says where). At each minor release, run `pnpm --dir website docusaurus docs:version <major.minor>`, then rewrite
  `https://github.com/nwilbert/given-js/blob/main/` and `…/tree/main/` to `blob/v<version>/` and
  `tree/v<version>/` in the new `website/versioned_docs/version-<major.minor>/`, leaving links into
  pytest-given on `main`, and commit both. A patch release edits that copy
  directly when its fix touches the docs.

## Dependencies

- Versions are pinned exactly. Vitest's is in the `catalog:` of `pnpm-workspace.yaml`, since
  several packages need the same one.
- pnpm refuses a version published too recently. Pin an older release instead of adding a
  `minimumReleaseAgeExclude` entry.
- TypeScript stays on 6.0 until typescript-eslint supports TypeScript 7. The code stays valid
  under 7 (`erasableSyntaxOnly`, no deprecated options), so the upgrade is a version bump.
- Every package a package's `src/` imports is declared in its own `package.json`. pnpm's
  strict `node_modules` catches the rest.
- The Vitest peer range starts at the lowest version CI proves (`GIVEN_PACKED_VITEST=minimum`).
  Raise its lower bound when the code starts using a newer Vitest API.
- Renovate (`renovate.json`) updates dependencies weekly once its GitHub App is installed on the
  repository, which it is not yet. Non-major updates merge into main by
  themselves once CI passes on their branch; majors open a pull request. An update waits three
  days after its release, and one of a published package's `dependencies` two weeks, since it
  reaches every user. Its `allowedVersions`
  rules hold TypeScript below 7 and `@types/node` at the oldest supported Node.js. A custom manager
  updates the pytest-given that `scripts/pytest-given.ts` pins for the scripts, and the same pin in Core's
  `report/render.ts`, which the reporter's `formats` run. Both files also pin
  `PYTEST_GIVEN_DEPENDENCIES_BEFORE`, the upload date uv resolves pytest-given's own dependencies
  by, and no manager moves it: move it by hand, in both files, when a pytest-given release needs
  a newer dependency (CI's render job then fails) or one of them ships a fix that matters.
- GitHub Actions are pinned to commit SHAs with the version in a comment. Renovate keeps both
  current.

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
- **Doc comments only for what the code cannot say**: a non-obvious invariant, a constraint that
  makes the shape necessary, a trap for the next reader. A line or two at most.
- Step-down rule: callers before callees, exported before internal. Read each file top-down.
- TDD: write tests first.
- Cross-platform: everything passes on native Windows, macOS, Linux and WSL. Never hardcode a path
  separator. Paths stored in a report are POSIX and relative to the project root.
- Commit messages: single line, no co-author trailers, no leading file or area labels. Scope
  prefixes like `docs:` or `core:` are fine when they add information.
- Keep commits coherent: one logical change each, with its tests.
- New specs land under `docs/specs/proposed/`. When a spec's implementation lands, `git mv` it up
  one level into `docs/specs/` in the same commit and fix its relative links.
- Specs link into pytest-given by GitHub URL on its `main`
  (`https://github.com/nwilbert/pytest-given/blob/main/docs/specs/…`). pytest-given 0.7.0 is the
  first release that reads Given.js's reports (report schema v1).
