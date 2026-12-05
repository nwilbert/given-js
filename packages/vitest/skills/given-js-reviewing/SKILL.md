---
name: given-js-reviewing
description: Use when reviewing Given.js scenarios in a TypeScript or JavaScript project — checking step text against the code that follows each step, or auditing a glossary or tags, e.g. before merging changes to narrated tests
---

# Reviewing Given.js scenarios

Narration can be **audited, but nothing verifies it**. No tool compares a step's text to its code,
so a passing suite says nothing about whether the narration is true. Review in three layers:

1. A semantic audit judges each step's text against its code.
2. A completeness audit asks what the report leaves out.
3. A last pass checks the glossary and tags.

Given.js has no narration lint yet, so layer 1 carries what a lint would catch too: a step line with
no code after it, a `Then` that asserts nothing, a `When` before its arrangement.

## 1. Semantic audit: step text against step code

**Reviewing a change? Diff the Markdown report first.** Write the report at the base and at the head
of the change (`GIVEN_OUTPUT=<dir> npx vitest run`, adding `--project <name>` when the config has
several projects, whose report is `<dir>/<name>/report.json`), render each with
`pytest-given report <dir>/report.json --format md --no-lines`, and diff the two. The Markdown has no
timestamps or commit SHAs, so the diff shows exactly how the described behavior changed, and it tells
you what to audit. Compare it with the code diff in both directions. Changed narration means its code
needs another check. Changed code under unchanged narration is the typical sign of drift.

**No base to compare with**, as on a branch that adopts Given.js? Audit the whole suite, starting with
the scenarios whose tests the branch changed.

A step's code is the statements from its line to the next step line. Open the test file at each
scenario's `source` (its `relpath` and `line` in the report) and read the narration against it. A step recorded by
a `beforeEach` or `beforeAll` hook, a `test.extend` fixture or a `When.helper` sits elsewhere in the
file or in a helper module.

**Step text may abstract, but it must never overstate.**

- **Values:** a quantity, date or amount in the text must match the code's data, even when every
  assertion passes. Ask for a hole (`${BATCH_SIZE}`) over a literal copied from a constant.
- **Phrase pairs:** in `${paid ? 'is confirmed' : 'stays pending'}` the true phrase comes first, and
  nothing checks that the words fit. Read the first phrase against a row whose value is `true`.
- **Quantifiers:** "each", "every", "both" or "all" claims every item it covers. Assertions on a
  sample overstate it.
- **Outcomes:** everything a `Then` claims must be asserted after it, on a value the code under test
  produced. A "never called" claim needs recorded calls asserted, not a stub that throws, whose error
  the code may catch.
- **Empty steps:** a step line followed directly by the next step line has no code: it is a lie in
  the report.
- **Rows:** in a parameter table, every step, a `Given` too, must hold for every row.
- **Strength:** an assertion must fail when its claim is false. `expect(total).toBeGreaterThan(0)`
  under "the total includes the late fee" passes without the fee too.
- **Expected errors:** the `then` of ``When`…`.Then`…`;`` must not claim more than the `toThrow`
  argument checks. When it promises the message names the offender, the argument must fail without
  that detail.
- **Expected failures:** a `test.fails` scenario reports as an expected failure; check that its body
  fails for the reason its narration states.
- **Actions:** what the `When` names must be what its code calls.
- **Attachments:** content that differs on every run, such as a timestamp or a generated ID, shows
  the scenario as changed in every delta report.
- **Vocabulary:** each referenced term should show up in the names inside the step's code. A term
  ref must also mean its term, not just share its word. Flag drift once per term, and don't prescribe
  which side should be renamed.
- **Removal:** removing Given.js must leave the test running as before. Flag a test that reads a value
  from a step, wraps logic in a callback for Given.js, or depends on Given.js to pass.

## 2. Completeness audit: what the report doesn't say

Layer 1 asks whether the narration is true. It doesn't catch a report that is true line by line but
leaves out what matters. When the question is "does this capture the essentials?", follow
[references/completeness.md](references/completeness.md).

## 3. Glossary and tags

When the change touches the glossary or tags, or the review audits them, follow
[references/hygiene.md](references/hygiene.md). A generated glossary module that differs from its
glossary is caught by `npx given glossary --check`; run it.

## Findings are advisory review comments

For each finding, give the file:line, what the narration claims, what the code actually does, and why
it matters. Rank findings, most serious first:

1. **False claims:** overstatement found in layer 1, or a glossary row stating behavior that no
   scenario demonstrates or that a scenario contradicts.
2. **Language drift.**
3. **Behavior without a scenario.**
4. **Glossary and tag hygiene** (layer 3).
5. **Report legibility** (below).

**Report legibility can be reviewed; taste can't.** Read the scenario titles alone, as a list, by
test file:

```bash
jq -r '.scenarios | group_by(.source.relpath)[]
       | .[0].source.relpath, (map(.narration.text) | unique[] | "  " + .)' report.json
```

Flag a title that can't be understood without its steps, is a question or a phrase, breaks sentence
case, ends in a period, or carries a status note. Flag twins: two titles that don't tell their
scenarios apart. Say which one keeps the scenario: the one whose test proves the title.

Flag these in parameter tables: a column that only makes sense next to a value another step fixes, a
column of printed objects, a padded or empty string narrated without `literal(…)`, a label column the
body turns back into data, a case ID that only repeats a column's value, an outcome derived from an
input in the body, and sibling scenarios that should be one table. The fixes are in the authoring
skill's [parameter-tables.md](../given-js-authoring/references/parameter-tables.md). Report all
legibility problems as one combined finding.

For reading, citing and comparing reports, pytest-given's `pytest-given-navigating`,
`pytest-given-citing` and `pytest-given-delta` skills work on Given.js's report.

_These files are installed by `npx given skills install` and overwritten on reinstall — don't edit
them in place._
