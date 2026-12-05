# Completeness audit: what the report doesn't say

Start from what the project promises, then from the implementation, and ask what the report leaves
out. In a review of a change, limit the search to the code it touches. In a review of the whole
suite, the promises set the scope.

- **Promises without a scenario.** A project states its behavior in release notes or a changelog,
  in the user documentation, and in glossary rows that make a claim ("must be unique"). Check that a
  scenario demonstrates each claim. Start with the newest entries. A claim narrated only in part is a
  finding too. Prefer adding a scenario to weakening the claim. When a scenario contradicts a
  glossary row, the row is a false claim.
- **Behavior without a scenario.** Go through the branches of the code under review that carry
  behavior: a scoping rule, a precedence decision, a fallback path. Check that each rule among them
  has a scenario that names it. An edge case of a narrated rule stays a plain test. A rule that only
  a test without `scenario()` covers is invisible in the report. A branch with no test at all rates
  higher. A rule narrated at the wrong layer is a finding too: several callers each repeating a rule
  a shared function decides, or a unit scenario whose title claims what the system does with no other
  scenario showing a run reaching that code. Look among the tests without `scenario()` first; the
  right one often exists already.

  List the test files that hold no scenario, and the tests next to scenarios that have none:

  ```bash
  # test files without a single scenario(…)
  grep -rL --include='*.test.*' 'scenario(' tests src
  # tests without scenario(…) in files that hold one
  grep -rl --include='*.test.*' 'scenario(' tests src | xargs grep -nE "^\s*(test|it)(\.\w+)*\(" | grep -v 'scenario('
  ```

  Adjust the directories to the project's. In the second list, read the test names for rules a user
  would recognize, and skip the edge cases.

- **Parameter tables that can't show what decides.** For each input that decides a `test.for`
  scenario's outcome, some row should change only that input and flip the outcome. Without such a
  row, the table only lists examples. Ask for the contrast row, at the boundary if there is one,
  instead of splitting the table.
