---
title: Narration lint
---

# Narration lint

The narration lint checks the report a run builds, and its glossary, for narration that the rules
below can catch: a scenario without a When, a word the glossary avoids, a tag that duplicates a
term. It runs after the tests, on the steps that ran, and never changes the report.

Turn it on with the `lint` option, under Vitest in the plugin's options and under Playwright in the
reporter's:

```ts
given({
  lint: {
    enabled: true,
    rules: { 'missing-phase': 'error', 'dead-term': 'warn' },
    ignore: ['missing-phase: test/kiosk.test.ts > refunds > *'],
  },
});
```

`GIVEN_LINT=true` or `GIVEN_LINT=false` turns it on or off for one run, over `enabled`.

## Rules

Each rule has a default severity. A `warn` lint finding prints in the summary at the end of the
run. An `error` lint finding prints too, and fails the run once the report is written.

| Rule                        | Default | Catches                                                                                                                                                                                                                                                            |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `missing-phase`             | `warn`  | A passed scenario that is missing one of the phases Given, When or Then. Steps in hooks and fixtures count. A parameterized scenario is checked once, not once per case.                                                                                           |
| `tag-shadows-term`          | `warn`  | A scenario tag that matches a glossary term, so the same concept has two names.                                                                                                                                                                                    |
| `avoided-word`              | `warn`  | An [avoided word](../narration/glossary.md) of a glossary term, or its S-form, in the text of a scenario title or a step, in any case. Term refs, values and code spans are not checked, but both phrases of a Boolean phrase pair are. Use a term ref, or reword. |
| `unresolved-definition-ref` | `warn`  | A bold span in a glossary definition that names no term of the glossary, often left behind when a term is renamed. Fix the name, or use italics for emphasis.                                                                                                      |
| `dead-term`                 | `off`   | A glossary term that no scenario title and no step uses. Turn it on if every glossary term should be used.                                                                                                                                                         |

The rules that read a step's code, such as a `Then` that checks nothing, come with an ESLint plugin
in a later release.

## Configuration

`rules` sets a rule's severity: `'off'`, `'warn'` or `'error'`. An unknown rule or severity fails
the run before any test runs, and so does an `ignore` entry's prefix that names no rule.

Each `ignore` entry is a pattern, with `*` for any run of characters and `?` for one, optionally
limited to one rule by a `rule:` prefix. It matches a finding's subject:

- a scenario's ID, as the report shows it (`test/kiosk.test.ts > refunds > pays back`), or a case's
  node ID for a case of its own. Brackets match themselves, so `… > pays [1]` names one case.
  Playwright joins an ID's parts with `›`, not `>`: `tests/kiosk.spec.ts › refunds › pays back`.
- the tag, for `tag-shadows-term`, as its derived ID (`glossary`).
- the term's ID, for `dead-term` and `unresolved-definition-ref` (`dead-term: legacy-*`).

An entry that no longer matches any lint finding is a `stale-ignore` error, which keeps the list
from growing out of date. The lint is meant for whole runs: under a filter, an entry for a scenario
that did not run is stale.

A sharded run lints once, when the shards are merged: `vitest --merge-reports` or Playwright's
`merge-reports`.

## Output

```
Given.js: narration lint (2 findings, 1 error)
ERROR missing-phase  test/kiosk.test.ts > buys a coffee  missing: When (kiosk.test.ts:12)
WARN  avoided-word   test/kiosk.test.ts > refunds        step text uses 'client', which the glossary avoids in favour of 'Guest' (kiosk.test.ts:31)
```

Each line gives the severity, the rule, the subject, the message and where it points. A run with no
lint findings prints `narration lint (no findings)`, so a clean run is told apart from one with the
lint off.
