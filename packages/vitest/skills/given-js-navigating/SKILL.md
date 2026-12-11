---
name: given-js-navigating
description: Use when exploring or onboarding to a TypeScript or JavaScript codebase whose tests use Given.js (scenario() tests, a glossary) — to learn what the system does, find which scenarios cover a behavior, tag, or glossary term, or see what currently fails
---

# Navigating a codebase through its Given.js report

The test suite describes itself. The rendered scenarios are a behavioral spec, and the glossary maps
the domain. Read the narration instead of working backwards from test bodies. Answer every "which
scenarios …?" question from the report JSON, not with grep: term refs go through handles such as
`Pg.Guest.l`, so a text search misses some or counts them twice.

Run Vitest the way the project does. `npx given report` renders the report through uv, which has to
be installed; querying the JSON needs no uv.

## Orientation: first contact

1. **Look for an existing report.** The plugin's `output` option in the Vitest config names its
   directory, and a `report.json` or `.md` may be committed or published by CI. It is the spec of the
   last run, and reading it costs no suite run. Write a fresh one only when there is none, or when
   the question is about _this_ checkout. A report covers only what its run selected: compare the
   test files it lists (`[.scenarios[].source.relpath] | unique`) with the suite's, and its
   `metadata.commit_sha` with HEAD, before treating it as the whole spec.
2. **Read the glossary first.** The plugin's `glossary` option names it: a Markdown file, often
   `GLOSSARY.md`, or a module that declares it in code. It holds the domain vocabulary, with
   definitions.
3. **Render the spec.** Write a report outside the project, then print it as Markdown:

   ```bash
   GIVEN_OUTPUT=<dir> npx vitest run [<test file>...]
   npx given report <dir>/report.json --format md
   ```

   The `file:line > title` line under each heading leads back to the code. With several Vitest
   projects, add `--project <name>` to the run; the report is then `<dir>/<name>/report.json`.

## Structured questions: JSON and jq

For questions like "which scenarios are tagged X, name term Y, or fail", query `report.json`. The
full shape and more recipes are in [references/report-json.md](references/report-json.md).

"Is this area covered?" usually spans several glossary terms, a tag and a directory. Match any of
them:

```bash
jq -r '.scenarios[] | select(([.. | .term_id? // empty] | any(IN("late-fee", "waitlist")))
         or (.tags | any(startswith("billing")))
         or (.source.relpath | startswith("tests/billing/")))
       | .narration.text + " — " + .source.relpath + ":" + (.source.line|tostring)' report.json
```

Use the reference's recipes rather than writing your own: a `test.for` scenario keeps its failures
per case, and term refs nest at any depth. Without jq, load the JSON in Node.js. The recipes' logic
carries over.

These queries find only what exists. For where an area has no scenario, the reviewing skill's
[completeness.md](../given-js-reviewing/references/completeness.md) lists the tests without
`scenario()` and the test files without a single scenario.

For what changed between two releases, as stakeholders read it, build a delta report with the
`given-js-delta` skill. To review one change, diff the Markdown report instead, as the
`given-js-reviewing` skill describes.

## Traps

- **`vitest -t <pattern>` marks the rest as skipped.** The report then lists every other scenario of
  the files that ran as `skipped`, without steps. Select test files instead, or ignore those.
- **Scenario tags are report metadata.** Vitest's own filters don't know them. Filter by tag in the
  JSON.
- **No `report.json` after a run:** the plugin has no `output` and `GIVEN_OUTPUT` is unset, the run
  was a shard, or it was refused with a message at its end.
- **The Markdown report contains only scenarios.** The glossary is in the HTML report and in the JSON
  (`.glossary.terms[]`).
- **Don't hand-edit a citation** (`✅ [title](…#scenario=…)` in a Markdown document): the next
  `npx given citations update` rewrites it. Writing or repairing one is the `given-js-citing` skill's
  job. To learn why a scenario exists,
  `npx given citations check <documents> --report report.json --covering '<scenario id>'` lists the
  links that may cite it.

## When to go to the code

Go to the code to change behavior, or to check one scenario's narration against its body. Jump
straight to the scenario's `source.relpath` and `source.line` instead of searching for it.

_These files ship in the `@given-js/vitest` package: change them there. Edits to a project's installed
copy or pnpm link are lost when the package is upgraded or the skills are reinstalled, so keep a
project's own conventions in its instructions file._
