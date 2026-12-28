---
name: given-js-delta
description: Use when building or reading a delta report of a Given.js suite — which scenarios and glossary terms were added, removed or changed between two commits or releases — or when recording a retitled or moved test, or a renamed case or term, in `given-renames.toml`
---

# Building a delta report of a Given.js suite

A **delta report** lists the scenarios and glossary terms added, removed or changed between two report
JSONs, _before_ and _after_. `npx given delta <before.json> <after.json>` writes
`given-report/delta.json` and `given-report/delta.html`, or only what `--json <path>` and
`--html <path>` name. Given one delta JSON, it re-renders its HTML. It exits 0 whether or not anything
changed, and 2 when it can't build the delta.

A scenario pairs by its `id`, and then by an equal title. **The `id` is the test's file, `describe`
titles and title, so every retitled test reads as one scenario removed and one added**, unless the
**rename log** records it: `given-renames.toml` in the working directory, or `--renames <path>`.

## Choosing the two commits

**For each release:** start the first delta at the previous release tag, and each later one at the commit
the last published one ended at (`.metadata.after.metadata.commit_sha` in its JSON). Skip a release
whose delta lists no change. Pass `--title` in words the release's stakeholders know, and
`--after-label v<version>` if the commit has no tag yet.

**For a pull request:** _after_ is the merge commit that a GitHub `pull_request` run checks out, and
_before_ is its first parent, `HEAD^1`, which a shallow checkout lacks. The base branch's tip instead
would list its newer changes in reverse. Pass
`--before-label <base branch> --after-label "#<number>"`. A report's images are files beside it: take the
before report with its `report.json.attachments/` folder, not the JSON alone, and pass
`--embed-attachments` where only the delta's HTML is uploaded.

## Getting the two reports

Both must come from runs of the whole suite: a scenario that a partial run left out reads as
removed, and one that `vitest -t` left out as skipped. Under Playwright, run every project the
config runs: a scenario that ran in one project has no project column. Use committed reports or
CI's, if it kept them. Otherwise build each in a git worktree:

    git worktree add <scratch>/before <BEFORE_SHA>
    cd <scratch>/before
    <install the dependencies as the project does>
    GIVEN_OUTPUT=<scratch>/before-report npx vitest run    # or: npx playwright test

- With several Vitest projects, add `--project <name>` and read
  `<scratch>/before-report/<name>/report.json`.
- Unset `GITHUB_SHA`, `CI_COMMIT_SHA` and `BUILDKITE_COMMIT` for that run, or the report carries the
  current commit's SHA.
- Run `npx given delta` from the current checkout, so it reads the current rename log.
- **One Given.js and one runner version for both.** Another version can narrate a test or name its
  cases differently. On a schema version refusal or a version warning, install the current versions
  in the older worktree and write its report again. If the older suite can't run under them, no
  delta spans the change: say so.

## Reading the delta

The command prints a one-line summary (`delta: 1 added, 4 changed, 1 removed scenarios; …`). In the
JSON, each of `.scenarios[]` and `.glossary.terms[]` has a `change` (`added`, `removed` or `changed`)
and its `before` and `after` sides, and a scenario lists what changed in `changed_in`:

```bash
jq -r '.scenarios[] | [.change, (.changed_in | join(",")), (.after // .before).narration.text] | @tsv' given-report/delta.json
```

A scenario changes in its title, steps, tags, status or reason, parameters or attachments, never in
its ID, source location, duration or error. A term changes in its name, definition or avoided words.

## Triage

These are rename candidates:

- every suggested match, in the delta JSON's `.suggestions[]`: each is a rename-log entry (`table`,
  `old`, `new`, `cases`) to copy into `given-renames.toml` once you confirm it
- a removed scenario and an added one in the same file or `describe`, or in a file split off from it
- a removed term and an added one of the same kind
- a removed case and an added case of a paired scenario, whose generated case IDs differ

Resolve the terms first: a renamed term changes every scenario that names it.

Resolve each from git: `git diff --find-renames <BEFORE_SHA>..<AFTER_SHA>`, `git log -S '<old title>'`
for a retitled test, and `git log --diff-filter=R --stat` for a moved file. Then read both sides' steps
and test bodies: a rename states the same rule, not a similar, narrower or broader one, or its
opposite. Add an entry for each confirmed rename, and leave a genuine removal alone.

Re-run the delta after adding entries, until each remaining removed and added pair is genuine. If
Markdown documents cite the report, run `npx given citations check` after a rename and fix its
findings with the `given-js-citing` skill.

## Writing rename log entries

```toml
[[scenario]]  # retitled, and one case's ID changed
old = "tests/pricing.test.ts > A drink has a price"
new = "tests/pricing.test.ts > Each drink size has its price"
cases = { "200, 1.5" = "200, 2" }
rev = "3f2a9c1e5b7d40a8c6f2e19b4d7a0c3e8f5b6d21"

[[scenario]]  # only a case changed: leave `new` out
old = "tests/pricing.test.ts > Happy hour halves the price"
cases = { "happy-hour" = "happy-hour-weekdays" }

[[term]]
old = "room"
new = "suite"
rev = "8d41e07c2a9f4b6e1d3c5a7f9e0b2d4c6a8f1e35"
```

- `old` and `new` are scenario `id`s from the two reports, which never name a case. Copy them from
  the reports: a Playwright `id` joins its parts with `›`, not `>`. Renaming a
  `describe` or moving a file changes the `id` of every scenario in it: write an entry for each that
  the delta doesn't pair by its title.
- `cases` maps old case IDs to new ones. List only the changed ones.
- `[[term]]` holds term IDs (`Late fee` is `late-fee`).
- Entries apply in file order, so chains work (`A → B`, later `B → C`). A swap goes through a name
  neither test has.

**`rev`** is the commit that made the rename, as its full SHA on the default branch. An entry whose `rev`
lies outside the compared range is skipped, so a later test reusing the old title isn't paired with it;
one without `rev` applies to every comparison. Leave it out in the pull request that renames, whose
commits a squash merge drops, and fill it in at the release.

## Values that differ on every run

A scenario that shows as changed in every delta holds a per-run value, such as a timestamp or a
generated ID, in a step, cell or attachment. An image compares byte for byte, so a clock, an animation
or another platform's font rendering is such a value: freeze the time, turn animations off and compare
reports from one platform. The other fixes are in the authoring skill's
[scenarios.md](../given-js-authoring/references/scenarios.md), under "Arrangement".

_These files ship in the `@given-js/vitest` and `@given-js/playwright` packages alike: change them
there. Edits to a project's installed copy or pnpm link are lost when the package is upgraded or the
skills are reinstalled, so keep a project's own conventions in its instructions file._
