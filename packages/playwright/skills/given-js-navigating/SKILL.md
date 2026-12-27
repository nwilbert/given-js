---
name: given-js-navigating
description: Use when exploring or onboarding to a TypeScript or JavaScript codebase whose tests use Given.js (scenario() tests, a glossary) — to learn what the system does, find which scenarios cover a behavior, tag, or glossary term, or see what currently fails
---

# Navigating a codebase through its Given.js report

The test suite describes itself. The rendered scenarios are a behavioral spec, and the glossary maps
the domain. Read the narration instead of working backwards from test bodies. Answer every "which
scenarios …?" question from the report JSON, not with grep: term refs go through handles such as
`terms.guest`, so a text search misses some or counts them twice.

Run the tests the way the project does, under Vitest or Playwright Test.

## Orientation: first contact

1. **Look for an existing report.** The `output` option of the plugin in the Vitest config, or of
   the reporter in the Playwright config, names its directory, and a `report.json` or `.md` may be
   committed or published by CI. It is the spec of the last run, and reading it costs no suite run.
   Write a fresh one only when there is none, or when the question is about _this_ checkout. A
   report covers only what its run selected: compare the test files it lists
   (`[.scenarios[].source.relpath] | unique`) with the suite's, and its `metadata.commit_sha` with
   HEAD, before treating it as the whole spec.
2. **Read the glossary first.** The plugin's or reporter's `glossary` option names it: a Markdown
   file, often `GLOSSARY.md`, or a module that declares it in code.
3. **Render the spec.** Write a report outside the project, then print it as Markdown:

   ```bash
   GIVEN_OUTPUT=<dir> npx vitest run [<test file>...]        # or: npx playwright test
   npx given report <dir>/report.json --format md
   ```

   The `file:line > title` line under each heading leads back to the code. With several Vitest
   projects, add `--project <name>` to the run; the report is then `<dir>/<name>/report.json`.
   Playwright writes one report for all its projects.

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

Use the reference's recipes rather than writing your own: a `test.for` or loop scenario keeps its
failures per case, and term refs nest at any depth.

These queries find only what exists. For where an area has no scenario, the reviewing skill's
[completeness.md](../given-js-reviewing/references/completeness.md) lists the tests without
`scenario()` and the test files without a single scenario.

For what changed between two releases, as stakeholders read it, build a delta report with the
`given-js-delta` skill. To review one change, diff the Markdown report instead, as the
`given-js-reviewing` skill describes.

## Traps

- **`vitest -t <pattern>` marks the rest as skipped.** The report then lists every other scenario as
  `skipped`, without steps: those of files where nothing matched too, and a `test.for` once per
  case. Select test files instead, or ignore those. Playwright's `--grep` leaves them out of the
  report.
- **Scenario tags are report metadata.** Vitest's own filters don't know them, so filter by tag in
  the JSON. Under Playwright they are Playwright tags too: `--grep @<tag>` runs one.
- **No `report.json` after a run:** the plugin or reporter has no `output` and `GIVEN_OUTPUT` is
  unset, the run was a shard, it was refused with a message at its end, or a Playwright run's
  `--reporter` flag replaced the configured reporters.
- **The Markdown report contains only scenarios.** The glossary is in the HTML report and in the JSON
  (`.glossary.terms[]`).

To learn why a scenario exists, list the Markdown links that may cite it:
`npx given citations check <documents> --report report.json --covering '<scenario id>'`.

_These files ship in the `@given-js/vitest` and `@given-js/playwright` packages alike: change them
there. Edits to a project's installed copy or pnpm link are lost when the package is upgraded or the
skills are reinstalled, so keep a project's own conventions in its instructions file._
