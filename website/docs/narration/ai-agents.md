---
title: AI agents
---

# Working with AI agents

Agents write most tests now. With Given.js, the tests they write narrate the behavior they check,
and people review that narration in the report before the test code behind it.

## Agent skills

Two [Agent Skills](https://agentskills.io) ship in `@given-js/vitest`. They teach an agent to work
with Given.js as this documentation describes:

| Skill                | For                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------- |
| `given-js-authoring` | writing scenarios and glossary terms, and converting plain Vitest tests into scenarios |
| `given-js-reviewing` | checking step text against the code it narrates                                        |

`npx given skills install` copies them into `.claude/skills/`, where Claude Code and other harnesses
that follow the format find them, or into the directory `--dest` names. Reinstalling after an
upgrade overwrites them, so keep your own conventions in your project's instructions file.
`--check` fails when the installed skills differ from the package's, for a CI guard.

For reading, citing and comparing reports, pytest-given's own skills (`pytest-given-navigating`,
`pytest-given-citing` and `pytest-given-delta`, installed by `pytest-given skills install`) work on
Given.js's report as on any other.

## What the agent gets

- **A short summary of the suite.** The [Markdown report](https://nwilbert.github.io/pytest-given/latest/markdown-report/)
  holds a run's narration in a fraction of the tokens of the test code it summarizes.
- **A controlled vocabulary.** A [glossary](./glossary.md), read from the `GLOSSARY.md` you already
  keep or declared in code, gives the agent the same domain terms in every session, and a generated
  module makes a misspelled term a type error.

## What reviewers get

Each step line keeps a claim about behavior next to the code that checks it. Asking whether the code
after ``When`I insert ${euros} euros`;`` inserts that amount is quicker than reading the test code,
and the claim can't drift from the code the way separate documentation does.

- **Changes in prose.** A [delta report](https://nwilbert.github.io/pytest-given/latest/delta-report/)
  lists only the scenarios and glossary terms a change added, removed or changed.
- **Specs that stay true.** A design spec can [cite](https://nwilbert.github.io/pytest-given/latest/guide/citations/)
  the scenarios that implement it, and `pytest-given citations check` fails CI when one of them stops
  passing or disappears.

**Narration is auditable, not verified.** The agent writes both the code and the claim about it,
and nothing checks that a step's text matches its code. Given.js has no narration lint yet, so read
step text against the code in review, as the `given-js-reviewing` skill does, and treat the report
as a review aid, not as evidence.

## Adopting selectively

Mark the tests that state behavior with `scenario()`, and leave plumbing, such as trivial getters,
constructors and round-trips, as plain tests.
