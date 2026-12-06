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

`pnpm self-report` runs the `narrated` project and writes `report.json` and `report.md` into
`self-report/`, both committed, with `report.html` beside them, gitignored. It sets
`GIVEN_SELF_REPORT`, which only the root config reads: the Vitest runs the adapter's tests start
inherit the environment, and would take `GIVEN_OUTPUT` for their own. The Markdown is rendered with
`--no-lines`, so it holds no time, commit, duration or line, and two runs of the same narration
write the same file. That needs the report's scenarios in the same order on every run, which the
reporter gives them by test file path: Vitest finishes its files in any order.

`scripts/render-examples.ts` renders the committed `report.json` beside the examples' golden
reports, so CI's render job checks that pytest-given reads it, and the docs build renders it into
the Examples page. `scripts/pytest-given.ts` holds the pytest-given the scripts run.

## The committed report

As pytest-given commits its own: the Markdown's diff shows in each commit, and in a pull request,
how the narration changed. CI's `self-report` job runs `pnpm self-report` and fails when
`report.md` differs from the committed one, which is what keeps it current. The JSON is committed
as the run wrote it, time, commit and durations included, so it changes on every run; it is checked
only through the Markdown written with it, and is there for the delta's base.

## Delta reports

On a pull request, the `self-report` job builds
[pytest-given's delta](https://nwilbert.github.io/pytest-given/latest/delta-report/) of the
self-report committed on the merge commit's first parent, the base, against the one it just
regenerated, as pytest-given's CI does. The delta's counts go to the run summary, its HTML to the
`self-report-delta` artifact. A `delta-comment` job posts the counts and the artifact's link on
the pull request, and edits that comment on later pushes; it is a job of its own, so the write token
never meets the pull request's code. A fork's pull request gets no write token, and its delta stays
on the run summary. A base without a committed self-report, or with a report of another schema
version, gets no delta, and the job still passes.

## Writing self-report scenarios

As pytest-given's:

- One scenario per rule, in the test that best states it; the edge cases around it stay plain.
- New or changed user-facing behavior needs a scenario, not only a test.
- Steps name GLOSSARY.md's terms through `Gj`. `.l` lowercases a term mid-sentence; a proper noun,
  such as *Markdown glossary*, takes the bare form.
- The steps say what the test checks, in its order: a `Then` before the assertions it states.

## Left open

- A delta of the examples, or of a release against the one before, as pytest-given keeps for its
  releases.
- The narration lint, once Given.js has one
  ([proposed](proposed/2026-11-27-typescript-lint-design.md)), as a gate on the self-report.
