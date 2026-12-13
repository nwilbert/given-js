---
title: AI agents
---

# Working with AI agents

Agents write most tests now. With Given.js, the tests they write narrate the behavior they check,
and people review that narration in the report before the test code behind it.

## Agent skills

Five [Agent Skills](https://agentskills.io) ship in `@given-js/vitest` and `@given-js/playwright`
alike. They teach an agent to work with Given.js as this documentation describes, under Vitest
and Playwright Test:

- **`given-js-authoring`:** writing scenarios and glossary terms, and converting plain Vitest or
  Playwright tests into scenarios.
- **`given-js-reviewing`:** checking step text against the code it narrates.
- **`given-js-navigating`:** learning a codebase from its report, and finding the scenarios that cover
  a behavior, tag or term.
- **`given-js-citing`:** citing scenarios from a Markdown document, and repairing citations.
- **`given-js-delta`:** comparing the reports of two commits or releases, and recording renames.

Install them into your repository, where Claude Code and other harnesses that follow the format
find them:

```bash
npx given skills install
```

They land in `.claude/skills/`, or in the directory `--dest` names. Reinstalling after an upgrade
overwrites them, so keep your own conventions in your project's instructions file. `--check` fails
when the installed skills differ from the package's, for a CI guard. See
[The given command](./reference/given-command.md#given-skills-install).

### Linking them with pnpm

pnpm 12.18 or later can link the skills instead of copying them:

```bash
pnpm approve
```

It asks which of the package's skills to link and, the first time, into which directories. Each
directory belongs to a coding agent, so select the ones your team uses: `.claude/skills` for Claude
Code, for example. In a project with both adapters, approve the skills of one: they are the same,
and pnpm would give the second copy of each a longer name. pnpm records the answers in
`pnpm-workspace.yaml`:

```yaml
permissions:
  '@given-js/vitest':
    skills:
      [given-js-authoring, given-js-citing, given-js-delta, given-js-navigating, given-js-reviewing]

skills:
  dirs:
    - .claude/skills
```

Commit that file, and `pnpm install` creates the links in every other checkout. They lead to the
installed package, so an upgrade updates the skills too. Don't run `given skills install` for the
same directory: pnpm gives a skill whose name is already taken there a second, longer name.

## Reviewing what an agent wrote

The agent writes both the code and the claim about it, and nothing checks that a step's text matches
its code: Given.js has no narration lint yet. So the report is a review aid, not evidence. Read the
step text against the code it narrates, as the `given-js-reviewing` skill does: asking whether the
code after ``#!ts When`I insert ${euros} euros`;`` inserts that amount is quicker than reading the test
cold.
