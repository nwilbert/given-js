---
name: given-js-authoring
description: Use when writing or changing scenario(…) tests or glossary terms in a TypeScript or JavaScript project that uses Given.js, or converting plain Vitest tests into scenarios
---

# Authoring Given.js scenarios

Given.js turns Vitest tests into a narrated behavioral spec. A test with `scenario()` among its
options describes itself in `Given`/`When`/`Then` step lines, and its steps can speak a glossary's
vocabulary. Given.js writes the report JSON that [pytest-given](https://github.com/nwilbert/pytest-given)
renders as HTML or Markdown. The report is only as good as the narration, and these guides keep it
truthful.

## Core principle

**The narration is the spec.** Write the scenario title and the step lines before the code between
them, then write the code to match. When the text comes before the code, the two can't drift apart
from the start.

**Removing Given.js from a test is deleting lines.** Every spelling serves this rule: a step is a
statement of its own, `scenario()` is one more argument to Vitest's own `test`, `cases(…)` and
`named(…)` return what they take, and no test logic depends on Given.js. Never make a test read a
value from a step, move code into a callback for Given.js's sake, or replace a Vitest function.

## What to read when

Read the guide for what you are about to change, not all of them:

| Working on                                                           | Read                             |
| -------------------------------------------------------------------- | -------------------------------- |
| Marking tests with `scenario()`, writing or editing steps            | `references/scenarios.md`        |
| A `test.for` scenario, or merging sibling scenarios into one         | `references/parameter-tables.md` |
| Adding, renaming, or reorganizing glossary terms, or the `Pg` module | `references/glossaries.md`       |
| Exact exports, signatures, step-text forms and plugin options        | `references/api.md`              |

`references/api.md` matches the installed package version, so prefer it to external docs for
syntax questions.

## When the report doesn't show what you expect

- **No `report.json` at all:** the plugin has no `output` and `GIVEN_OUTPUT` is unset; the run was a
  shard (merge the blobs first); a refusal printed at the end of the run; or the config has several
  projects, whose reports are in `<output>/<project>/`.
- **A test is missing:** it has no `scenario()`. Given.js warns once that its steps record nothing.
- **A step is missing:** it ran in an `aroundEach` hook, or outside any test (a module's top level,
  a promise that outlived its test). Both warn once.
- **The run fails with a grouping refusal:** a `test.for` scenario's cases can't share one tree. See
  `references/parameter-tables.md`.
- **The Glossary tab is empty:** the plugin has no `glossary` option. See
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

The plugin writes the report when it has an output directory:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({ plugins: [given({ output: 'reports/given' })] });
```

`GIVEN_OUTPUT=<dir>` sets the directory for one run instead. A config with several Vitest projects
records one per run (`vitest --project <name>`), into `<output>/<project>/report.json`. Only a
project that installs the plugin counts, so a plain project beside it runs along. Sharded runs
write no report until `vitest --merge-reports <dir>` merges their blobs; with several projects,
the merge takes `--project <name>` too and writes that project's report.

Reading, citing and comparing the report are pytest-given's, whose `report`, `citations` and `delta`
commands `npx given` runs through uv, which has to be installed: `npx given report <report.json>`
renders it, and pytest-given's `pytest-given-navigating`,
`pytest-given-citing` and `pytest-given-delta` skills (installed by `pytest-given skills install`)
work on Given.js's report as on any other.

## Verify before committing

Run Vitest the way the project does, such as `pnpm test` or `npx vitest run`.

- Render the scenarios you changed and read the output as a spec. Every step must describe something
  its code actually does: `npx given report reports/given/report.json --format md`.
- If the project commits a generated glossary module, `npx given glossary --check` fails when it is
  stale. Run it before the tests, which regenerate the module.
- If Markdown documents cite the report, run
  `npx given citations check <documents> --report reports/given/report.json` and hand its
  citation findings to the `pytest-given-citing` skill. It recognizes report links by the URL the
  plugin's `reportUrl` option stores in the report, or the one `--report-url` names. A changed step under the same narration
  changes no citation, so reread each sentence that `citations check --covering <scenario id>`
  lists, with the scenario's `id` from the report.
- If the project keeps a rename log (`given-renames.toml`), record a renamed test, case or term in
  it, as the `pytest-given-delta` skill describes.

Reviewing someone else's narration rather than writing your own? Use the `given-js-reviewing`
skill. It restates these rules as a review rubric.

_These files ship in the `@given-js/vitest` package: change them there. Edits to a project's installed
copy or pnpm link are lost when the package is upgraded or the skills are reinstalled, so keep a
project's own conventions in its instructions file._
