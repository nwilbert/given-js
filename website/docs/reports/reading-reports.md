---
title: Reading reports
---

# Reading reports

Given.js writes the same report pytest-given's own suites write, so everything pytest-given does
with a report works on it. pytest-given's documentation covers each form:

- **[HTML report](https://nwilbert.github.io/pytest-given/latest/html-report/):** one
  file with every scenario, its steps and parameter table, filters by tag, status and glossary term,
  and the Glossary tab. Open it locally or attach it to a CI run. The
  [images](../narration/attachments.md#where-images-are-stored) a scenario attaches are stored in a folder
  next to it, unless you render it with `--embed-attachments`.
- **[Markdown report](https://nwilbert.github.io/pytest-given/latest/markdown-report/):** the same
  run as text, for pull request diffs and for agents.
- **[Delta report](https://nwilbert.github.io/pytest-given/latest/delta-report/):** the scenarios
  and glossary terms added, removed or changed between two reports, for a change or a release.
- **[Citations](https://nwilbert.github.io/pytest-given/latest/guide/citations/):** links from a
  design spec or a README to scenarios, tags and glossary terms, each preceded by its current status, and
  a CI check that fails when a cited scenario stops passing.

[`npx given`](../reference/given-command.md#given-report-given-citations-and-given-delta) runs the
pytest-given commands behind them. [Producing reports](./producing-reports.md) shows how to render a
report, and the
[Examples](/examples) page shows the example suites' reports.
