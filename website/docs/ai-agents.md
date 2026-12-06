---
title: AI agents
---

# Working with AI agents

Agents write most tests now. With Given.js, the tests they write narrate the behavior they check,
and people review that narration in the report before the test code behind it.

## Agent skills

Two [Agent Skills](https://agentskills.io) ship in `@given-js/vitest`. They teach an agent to work
with Given.js as this documentation describes:

- **`given-js-authoring`:** writing scenarios and glossary terms, and converting plain Vitest tests
  into scenarios.
- **`given-js-reviewing`:** checking step text against the code it narrates.

Install them into your repository, where Claude Code and other harnesses that follow the format
find them:

```bash
npx given skills install
```

They land in `.claude/skills/`, or in the directory `--dest` names. Reinstalling after an upgrade
overwrites them, so keep your own conventions in your project's instructions file. `--check` fails
when the installed skills differ from the package's, for a CI guard. See
[The given command](./reference/given-command.md#given-skills-install).

pytest-given's own skills read, cite and compare reports, and work on Given.js's report as on any
other: `pytest-given-navigating`, `pytest-given-citing` and `pytest-given-delta`, installed by
`pytest-given skills install`.

## Reviewing what an agent wrote

The agent writes both the code and the claim about it, and nothing checks that a step's text matches
its code: Given.js has no narration lint yet. So the report is a review aid, not evidence. Read the
step text against the code it narrates, as the `given-js-reviewing` skill does: asking whether the
code after ``#!ts When`I insert ${euros} euros`;`` inserts that amount is quicker than reading the test
cold.
