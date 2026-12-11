# Completeness audit: what the report doesn't say

Start from what the project promises, then from the implementation, and ask what the report leaves
out. In a review of a change, limit the search to the code it touches. In a review of the whole
suite, the promises set the scope.

- **Promises without a scenario.** A project states its behavior in release notes or a changelog,
  in the user documentation, and in glossary rows that make a claim ("X takes precedence over Y",
  "must be unique"). Check that a scenario demonstrates each claim. An entry that fixes or refines a
  rule a scenario already states is covered by it: one scenario per rule, not per branch. Start with
  the newest, such as a changelog's unreleased entries. These gaps matter most, because readers trust
  the promise. A claim narrated only in part, such as the fix without the way to opt out, is a
  finding too. Prefer adding a scenario to weakening the claim. When a scenario contradicts a
  glossary row, the row is a false claim.
- **Behavior without a scenario.** Go through the branches of the code under review that carry
  behavior: a scoping rule, a precedence decision, a fallback path. Check that each rule among them
  has a scenario that names it. An edge case of a narrated rule stays a plain test. A rule that only
  a test without `scenario()` covers is invisible in the report. A branch with no test at all rates
  higher, because the spec looks complete while hiding it. A rule narrated at the wrong layer is
  also a finding. There are two cases. In one, several callers each repeat a rule that a shared
  function decides. In the other, a unit scenario's title claims what the system does, but its test
  only calls internal code, and no other scenario shows a run reaching that code. The second case is
  a false claim: mark a test that proves the title instead. Look among the tests without
  `scenario()` first; the right one often exists already.

  List the test files that hold no scenario, and the tests next to scenarios that have none:

  ```bash
  # test files without a single scenario(…)
  grep -rL --include='*.test.*' 'scenario(' tests src
  # tests without scenario(…) in files that hold one
  grep -rl --include='*.test.*' 'scenario(' tests src | xargs grep -nE "^\s*(test|it)(\.\w+)*\(" | grep -v 'scenario('
  ```

  Adjust the directories to the project's. The second list is a starting point, not a census: a test
  whose `scenario()` sits on a later line, or a `test.for` or loop whose title follows on the next
  line, shows up in it too. In a large suite it is long: read the test names for rules a user would
  recognize, and skip the edge cases. In the first list, a file that drives a user-facing surface
  end to end, such as a command line or a configuration option, is the likelier gap.

- **Parameter tables that can't show what decides.** For each input that decides the outcome of a
  `test.for` or loop scenario, some row should change only that input and flip the outcome. Without
  such a row, the table only lists examples, and the rule that decides between them stays
  unnarrated. Ask for the contrast row, at the boundary if there is one, instead of splitting the
  table into one scenario per row. A refusal can be a contrast row too. A sibling scenario with the
  flipped outcome doesn't replace a missing row, unless that row would be a [trivial control
  row](../../given-js-authoring/references/parameter-tables.md).
