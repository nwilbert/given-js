---
name: given-js-reviewing
description: Use when reviewing Given.js scenarios in a TypeScript or JavaScript project — checking step text against the code that follows each step, or auditing a glossary or tags, e.g. before merging changes to narrated tests
---

# Reviewing Given.js scenarios

Narration can be **audited, but nothing verifies it**. No tool compares a step's text to its code,
so a passing suite says nothing about whether the narration is true. Review in four layers:

1. The lint settles what a tool can decide.
2. A semantic audit judges what the lint can't.
3. A completeness audit asks what the report leaves out.
4. A last pass checks the glossary and tags.

Don't skip layer 1. It is cheaper and stricter than finding the same problems by reading.

Run the tests the way the project does, under Vitest or Playwright Test.

## 1. Structural gate: run the lint first

```bash
GIVEN_LINT=true npx vitest run        # or: GIVEN_LINT=true npx playwright test
```

`GIVEN_LINT=true` turns the lint on for one run, with the `lint` option's `rules` and `ignore`.
To also find terms no scenario uses, set `'dead-term': 'warn'` in `rules` for that run. Lint the
whole suite, not just the tests a change touches: an `ignore` entry for a test outside the selection
fails the run as `stale-ignore`.

`warn` lint findings print in the summary at the end of the run, an `error` lint finding fails the
run, and a clean run prints `narration lint (no findings)`. The rule catalog, and when an ignored
`missing-phase` is justified, are in the authoring skill's `references/lint.md`. A lint finding
that is a deliberate exception belongs on the project's `ignore` list; don't just let it pass in
review.

The lint's rules read the report, not a step's code, so layer 2 carries what they can't catch yet:
a step line with no code after it, a `Then` that asserts nothing, a `When` before its arrangement.

**If Markdown documents cite the report**, run
`npx given citations check <documents> --report <report.json>` and hand its citation findings to the
`given-js-citing` skill. Where a cited scenario's title or behavior changed, run
`npx given citations update`, then reread each sentence that `check` lists with
`--covering '<scenario id>'`, unresolved links included: the claim may no longer hold. A narrated
citation's body is the behavior its document claims, and a defining citation's the meaning, so a
contradiction is a false claim. A document without citations is no finding.

## 2. Semantic audit: step text against step code

**Reviewing a change? Diff the Markdown report first.** Write the report at the base and at the head
of the change (`GIVEN_OUTPUT=<dir> npx vitest run`, adding `--project <name>` when the config has
several projects, whose report is `<dir>/<name>/report.json`; or `GIVEN_OUTPUT=<dir> npx playwright
test`), render each with `npx given report <dir>/report.json --format md --no-lines`, and diff the
two. The Markdown has no timestamps or commit SHAs, so the diff shows exactly how the described
behavior changed, and it tells you what to audit. Compare it with the code diff in both directions.
Changed narration means its code needs another check. A changed step's code under unchanged
narration is the typical sign of drift: the behavior changed, but the spec didn't. If the merge
target has moved since the branch left it, judge vocabulary and actions against the code under test
as it will be after the merge. If the project keeps a rename log (`given-renames.toml`), a scenario
the diff removes and adds back under a new title needs an entry there, as the `given-js-delta` skill
describes, or every delta report lists it removed and added.

**No base to compare with**, as on a branch that adopts Given.js? Audit the whole suite. Start with
the scenarios whose tests the branch changed, then go through the rest file by file.

A step's code is the statements from its line to the next step line. Open the test file at each
scenario's `source` (its `relpath` and `line` in the report) and read the narration against it, so
you cite `file:line` straight from the file. A step recorded by a `beforeEach` or `beforeAll` hook, a
`test.extend` fixture or a function the test calls sits elsewhere in the file or in a helper module,
and a constant or helper the test uses may be elsewhere too, so read around before you judge a value.

**Step text may abstract, but it must never overstate.**

- **Values:** a quantity, date or amount in the text must match the code's data, even when every
  assertion passes. Ask for a substitution (`${BATCH_SIZE}`) over a literal copied from a constant.
- **Phrase pairs:** in `${paid ? 'is confirmed' : 'stays pending'}` the true phrase comes first, and
  nothing checks that the words fit. Read the first phrase against a row whose value is `true`:
  `${paid ? 'stays pending' : 'is confirmed'}` over code that confirms when `paid` runs green and
  reports the opposite.
- **Quantifiers:** "each", "every", "both" or "all" in a `Then` or a scenario title claims every item
  it covers. Assertions on a sample overstate it: ask for the rest to be asserted, or for the text to
  be narrowed.
- **Outcomes:** everything a `Then` claims must be asserted after it, on a value the code under test
  produced. A "never called" claim needs a `vi.fn()` asserted with `not.toHaveBeenCalled()`, not a
  stub that throws, whose error the code may catch.
- **Empty steps:** a step line followed directly by the next step line has no code: it is a lie in
  the report. A `When` right before a `Then` whose check catches the call's error (`toThrow`,
  `rejects`) is no finding. Before any other check, the call belongs after the `When`.
- **Rows:** in a parameter table, every step, a `Given` too, must hold for every row: "the run fails,
  saying ${error}" over a row that passes is false for that row. A conditional claim ("a coffee is
  brewed when the machine has beans") still holds on a contrast row where its condition fails, such
  as an empty machine that brews nothing.
- **Strength:** an assertion must fail when its claim is false.
  `expect(total).toBeGreaterThan(0)` under "the total includes the late fee" passes without the fee
  too. Data that keeps two parts in separate fields can't show their order.
- **Expected errors:** the `Then` of an expected error must not claim more than the `toThrow`
  argument checks. When it promises that the message names the offender, offers a hint or includes a
  file and line, the argument must fail without that detail: `toThrow('Gues')` matches the echoed bad
  input, not the did-you-mean suggestion. An alternation is only as strong as its weakest branch, so
  sibling scenarios that narrate _different_ refusals may all pass on one generic message. Pin what
  tells this refusal apart from the others.
- **Expected failures:** a `test.fails` scenario reports as an expected failure. Check that its test
  fails for the reason its narration states, not for an unrelated error.
- **Actions:** what the `When` names must be what its code calls. Watch for a `When` whose text reads
  like arrangement while its code also performs the action, which then appears nowhere in the
  report.
- **Attachments:** content that differs on every run, such as a timestamp or a generated ID, shows
  the scenario as changed in every delta report. So does a screenshot that shows a clock or an
  animation, since images compare byte for byte. The fixes are in the authoring skill's
  [scenarios.md](../given-js-authoring/references/scenarios.md).
- **Vocabulary:** each referenced term should show up in the names of the step's code: in the
  statements after it, and in the names of the code they call directly. A natural-language term over
  its class (`Room type` over `RoomType`) is no drift. A term ref must also _mean_ its term. One
  chosen just for its word (`Guest` in "the guest Wi-Fi password", for a term defined as the person
  who books) sends the reader to the wrong row. Flag drift once per term, not once per step, and
  don't prescribe which side should be renamed.
- **Removal:** removing Given.js must leave the test running as before. Flag a test that reads a value
  from a step, wraps logic in a callback for Given.js's sake, or depends on Given.js to pass.

For a large suite, split layer 2 by test file. The rendered Markdown splits at its scenario
headings, each followed by its `file:line > title` line. Hand each reviewer one test file's Markdown, the
rubric, and the paths of the test file, the glossary and the code under test, and have it return
findings. Where the harness and the user allow subagents, a cheap, fast model is enough, because the
rubric needs only that one file's context. Check a sample of their findings before you report them.
Title twins, rules narrated at the wrong layer and the list of titles need the whole suite, so the
coordinating reviewer does those.

## 3. Completeness audit: what the report doesn't say

Layer 2 asks whether the narration is true. It doesn't catch a report that is true line by line but
leaves out what matters. When the question is "does this capture the essentials?", for example on a
branch adopting Given.js or for a feature's first scenarios, start from the project's promises and
its implementation instead, and follow [references/completeness.md](references/completeness.md).

## 4. Glossary and tags

When the change touches the glossary or tags, or the review audits them, follow
[references/hygiene.md](references/hygiene.md). A generated glossary module that differs from its
glossary is caught by `npx given glossary --check`; run it.

## Findings are advisory review comments

For each finding, give the file:line, what the narration claims, what the code actually does, and why
it matters. Rank findings in this order, most serious first:

1. **False claims:** overstatement found in layer 2, a glossary row stating behavior that no scenario
   demonstrates or that a scenario contradicts, a citation that contradicts its prose. A false spec
   misleads every future reader.
2. **Language drift:** a drifting vocabulary does damage slowly instead of lying outright.
3. **Behavior without a scenario:** silence understates, which misleads less than a false claim.
4. **Glossary and tag hygiene** (layer 4).
5. **Report legibility** (below).

**Report legibility can be reviewed; taste can't.** The report is documentation, so how it _reads_
is in scope. Flag inconsistent casing or wording of the same concept across step texts. Read the
scenario titles alone, as a list, by test file:

```bash
jq -r '.scenarios | group_by(.source.relpath)[]
       | .[0].source.relpath, (map(.narration.text) | unique[] | "  " + .)' report.json
```

Flag a title that:

- can't be understood without its steps,
- is a question or a phrase, not a statement of the rule,
- breaks sentence case (a code identifier at the start keeps its case), ends in a period, carries a
  status note, or uses bold or italic nobody asked for.

Also flag twins: two titles that don't tell their scenarios apart. Twins are often worded
differently, so group the titles that state the same rule and compare their test files. The usual
pair is a unit test and an integration test. Say which one keeps the scenario: the one whose test
proves the title. The authoring skill's [scenarios.md](../given-js-authoring/references/scenarios.md)
has the rules under "Scenario titles".

Parameter tables are part of the document too. Flag these:

- A column that only makes sense next to a value another step fixes.
- A column that no step narrates.
- A column of printed objects or arrays.
- A padded or empty string narrated without `literal(…)`, which the table can't show.
- A label column that the body turns back into data, with no attachment showing the data.
- A case ID that misnames its row, or only repeats a column's value.
- An outcome that varies but has no column of its own, or that the body derives from an input.
- A phrase pair that only restates the value (`${kept ? 'true' : 'false'}`), or whose words don't
  lead back to the column's name.
- A Boolean narrated as a trailing `: ${flag}` where two phrases would read as a sentence.
- A trivial control row: a reader would assume its outcome, and it adds a Boolean, an `accepted` or
  `refused` column, a filler value, or a `Then` that only applies to the other rows.
- Sibling scenarios that should be one table: the same steps with one arrangement varied, or titles
  that negate each other.

The fixes are in the authoring skill's
[parameter-tables.md](../given-js-authoring/references/parameter-tables.md). Report all legibility
problems as one combined finding, not one per instance. A wording you would simply have chosen
differently is out of scope.

_These files ship in the `@given-js/vitest` and `@given-js/playwright` packages alike: change them
there. Edits to a project's installed copy or pnpm link are lost when the package is upgraded or the
skills are reinstalled, so keep a project's own conventions in its instructions file._
