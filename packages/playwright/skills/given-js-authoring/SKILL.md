---
name: given-js-authoring
description: Use when writing or changing scenario(…) tests or glossary terms in a TypeScript or JavaScript project that uses Given.js, or converting plain Vitest or Playwright tests into scenarios
---

# Authoring Given.js scenarios

Given.js turns Vitest and Playwright Test tests into a narrated behavioral spec. A test with
`scenario()` among its options describes itself in `Given`/`When`/`Then` step lines, and its steps
can speak a glossary's vocabulary. Given.js writes the report JSON that
[pytest-given](https://github.com/nwilbert/pytest-given) renders as HTML or Markdown. The report is
only as good as the narration, and these guides keep it truthful.

## Core principle

**The narration is the spec.** Write the scenario title and the step lines before the code between
them, then write the code to match. When the text comes before the code, the two can't drift apart
from the start.

**Removing Given.js from a test is deleting lines.** Every spelling serves this rule: a step is a
statement of its own, `scenario()` is one more argument to the runner's own `test`, `cases(…)` and
`named(…)` return what they take, and no test logic depends on Given.js. Never make a test read a
value from a step, move code into a callback for Given.js's sake, or replace a runner's function.

## What to read when

Read the guide for what you are about to change, not all of them:

| Working on                                                           | Read                             |
| -------------------------------------------------------------------- | -------------------------------- |
| Marking tests with `scenario()`, writing or editing steps            | `references/scenarios.md`        |
| A `test.for` scenario, or merging sibling scenarios into one         | `references/parameter-tables.md` |
| A suite under Playwright Test: setup, loops as tables, hooks         | `references/playwright.md`       |
| Adding, renaming, or reorganizing glossary terms, or the `Pg` module | `references/glossaries.md`       |
| Exact exports, signatures, step-text forms and plugin options        | `references/api.md`              |
| Turning on the narration lint, or acting on a lint finding           | `references/lint.md`             |

`references/api.md` matches the installed package version, so prefer it to external docs for
syntax questions.

## When the report doesn't show what you expect

- **No `report.json` at all:** the Vitest plugin or the Playwright reporter has no `output` and
  `GIVEN_OUTPUT` is unset; the run was a shard (merge the blobs first); a refusal printed at the end
  of the run; or a Vitest config has several projects, whose reports are in `<output>/<project>/`.
- **A test is missing:** it has no `scenario()`. Given.js warns once that its steps record nothing.
- **A step is missing:** it ran in an `aroundEach` hook under Vitest, a `beforeAll` or `afterAll`
  hook under Playwright, or outside any test (a module's top level, a promise that outlived its
  test). Each warns once.
- **The run fails with a grouping refusal:** the cases of a `test.for` scenario, or of a Playwright
  loop, can't share one tree. See
  `references/parameter-tables.md`.
- **The Glossary tab is empty:** the plugin or the reporter has no `glossary` option. See
  `references/glossaries.md`.
- **ESLint reports a step line as an unused expression:** turn on `allowTaggedTemplates` in
  `no-unused-expressions`. A step is a tagged template standing as a statement of its own.

## Adoption levels

Scenarios work on their own; using scenarios only is a perfectly good level. A glossary builds on
them: steps narrate in its vocabulary, where term refs render as kind-colored words and allow
filtering by term. On an existing codebase, start with scenarios: mark the tests that assert
behavior, and let glossary terms emerge from their narration. Adopt an existing `GLOSSARY.md` as a
Markdown glossary, or collect terms in a code glossary as you go.

## Writing the report

Under Vitest, the plugin writes the report when it has an output directory:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({ plugins: [given({ output: 'reports/given' })] });
```

Under Playwright Test, the reporter does, with the same options and paths relative to its config
(`references/playwright.md`):

```ts
// playwright.config.ts
reporter: [['list'], ['@given-js/playwright/reporter', { output: 'reports/given' }]],
```

`GIVEN_OUTPUT=<dir>` sets the directory for one run instead. A config with several Vitest projects
records one per run (`vitest --project <name>`), into `<output>/<project>/report.json`. Only a
project that installs the plugin counts, so a plain project beside it runs along. Sharded runs
write no report until `vitest --merge-reports <dir>` merges their blobs; with several projects,
the merge takes `--project <name>` too and writes that project's report. Under Playwright, one run
writes one report for all its projects, and `npx playwright merge-reports` merges shards.

`npx given report <report.json>` renders it. To answer questions from a report, cite it from a
document or compare two, use the `given-js-navigating`, `given-js-citing` and `given-js-delta`
skills.

## Verify before committing

Run the tests the way the project does, such as `pnpm test`, `npx vitest run` or
`npx playwright test`.

- Render the scenarios you changed and read the output as a spec. Every step must describe something
  its code actually does: `npx given report reports/given/report.json --format md`.
- If the project commits a generated glossary module, `npx given glossary --check` fails when it is
  stale. Run it before the tests, which regenerate the module.
- If Markdown documents cite the report, run
  `npx given citations check <documents> --report reports/given/report.json` and hand its
  citation findings to the `given-js-citing` skill. A changed step under the same narration changes
  no citation, so reread each sentence that the same command lists with
  `--covering '<scenario id>'`, the scenario's `id` from the report.
- If the project keeps a rename log (`given-renames.toml`), record a renamed test, case or term in
  it, as the `given-js-delta` skill describes.

Reviewing someone else's narration rather than writing your own? Use the `given-js-reviewing`
skill. It restates these rules as a review rubric.

_These files ship in the `@given-js/vitest` and `@given-js/playwright` packages alike: change them
there. Edits to a project's installed copy or pnpm link are lost when the package is upgraded or the
skills are reinstalled, so keep a project's own conventions in its instructions file._
