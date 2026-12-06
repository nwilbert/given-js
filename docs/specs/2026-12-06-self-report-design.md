# Self-Report — Design Spec

## Goal

Given.js's own test suite, narrated with Given.js, as
[pytest-given's self-report](https://github.com/nwilbert/pytest-given/blob/main/AGENTS.md#writing-self-report-scenarios)
narrates pytest-given's. A scenario states one rule Given.js keeps, in the test that checks it, in
the vocabulary of [GLOSSARY.md](../../GLOSSARY.md). The report is a reference for what Given.js
does, and the first suite outside the examples that uses Given.js in earnest.

The [design](2026-11-22-typescript-integration-design.md) left it for later, under its open
questions.

## The worker's state

Core keeps a worker's state on its global object, `shared(…)` in `shared.ts`: the recorder, the
rows `cases(…)` hands over, and the settings `configure(…)` sets. The runner and each test file
import separate copies of Core, and the global object is what lets them meet.

So a test of Given.js cannot run under Given.js's runner when the test drives that state itself.
Core's tests of the recorder start tests, enter bodies and set settings; under the runner they would
record into the test that runs them, and the runner into theirs. A second copy of Core does not help,
since every copy meets on the same global object. `scenario()`'s own tests claim rows the same way.

These tests, the worker-state tests, run without Given.js. Every other test may be narrated.

## Projects

The root configs split the tests into two Vitest projects, through `vitest.projects.ts`:

- `narrated`: every test but the worker-state tests, with `given(…)` in the project's own `plugins`.
- `worker-state`: the worker-state tests, which keep Vitest's own runner.

`vitest run` runs both. Given.js used to refuse a run of two projects. It now records only the
projects running its runner, which the plugin installs, so a project without the plugin runs beside
one with it. That is a feature of its own, for any suite with plain tests beside narrated ones, and
[Projects & shards](https://nwilbert.github.io/given-js/docs/reports/projects-and-shards/)
documents it.

The plugin reads GLOSSARY.md as a table glossary and generates `glossary.generated.ts`, whose handle
is `Gj`. Tests in both packages import it, and `@given-js/vitest` by name, which the root's
`devDependencies` link.

## Coverage

The coverage gates measure what the tests reach in each package's sources. Under the plugin, the
runner and the narration run Core's recorder too, and would count for lines no test checks.

So the coverage configs run Given.js from its build. A Vite plugin, `narrationFromDist()`,
resolves a `@given-js/*` import to `dist/` unless a package's own `src/` imports it: the plugin, the
runner, the narration and the generated module then run from `dist/`, which no gate measures, while
the adapter's sources still import Core's sources. Both copies meet on the global object, as the
runner's and a test file's copy always do. The coverage scripts build first.

`pnpm test` runs from the sources, without a build: it loads the config natively under the
`@given-js/source` condition, as the examples run, so the plugin is the sources too.

## Running it

`pnpm self-report [dir]` runs the `narrated` project and writes `report.json`, `report.md` and
`report.html` into `<dir>/narrated/`, `self-report/` by default. It sets `GIVEN_SELF_REPORT` and
`GIVEN_SELF_REPORT_FORMATS`, which only the root config reads: the Vitest runs the adapter's tests
start inherit the environment, and would take `GIVEN_OUTPUT` or `GIVEN_FORMATS` for their own.

`scripts/render-examples.ts` runs it beside the examples. The docs build renders it into the
Examples page, and CI's render job checks that pytest-given renders it. Nothing of it is committed
but the generated module.

## Writing self-report scenarios

As pytest-given's:

- One scenario per rule, in the test that best states it; the edge cases around it stay plain.
- New or changed user-facing behavior needs a scenario, not only a test.
- Steps name GLOSSARY.md's terms through `Gj`. `.l` lowercases a term mid-sentence; a proper noun,
  such as *Markdown glossary*, takes the bare form.
- The steps say what the test checks, in its order: a `Then` before the assertions it states.

## Left open

- Committing the Markdown self-report, so a pull request's diff shows how the narration changed, as
  pytest-given commits its own. It wants the time and durations normalized, as the golden reports
  are.
- The narration lint, once Given.js has one
  ([proposed](proposed/2026-11-27-typescript-lint-design.md)), as a gate on the self-report.
