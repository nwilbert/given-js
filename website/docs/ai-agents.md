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

They are copied to `.claude/skills/`, or in the directory `--dest` names. Reinstalling after an upgrade
overwrites them, so keep your own conventions in your project's instructions file. `--check` fails
when the installed skills differ from the package's, for a CI guard. See
[The given command](./reference/given-command.md#given-skills-install).

### Linking them with pnpm

pnpm 12.30 or later can link the skills instead of copying them:

```bash
pnpm approve
```

It asks which of the package's skills to link. In a project with both adapters, approve the skills
of one: they are the same, and pnpm would give the second copy of each a longer name. pnpm records
the answer in `pnpm-workspace.yaml`:

```yaml
permissions:
  '@given-js/vitest':
    skills:
      [given-js-authoring, given-js-citing, given-js-delta, given-js-navigating, given-js-reviewing]
```

pnpm links the skills into each agent skill directory at the root of the workspace, such as
`.claude/skills` for Claude Code or `.agents/skills`. It creates one only for a coding agent that
runs it and says so in its environment, as Claude Code does. Into each directory it writes a
`.gitignore` that lists the links. Commit that file and `pnpm-workspace.yaml`, and `pnpm install`
creates the links in every other checkout. They lead to the installed package, so an upgrade
updates the skills too. Don't run `given skills install` for the same directory: pnpm gives a skill
whose name is already taken there a second, longer name.

pnpm 12.18 to 12.29 also asked for the directories, and recorded them in `pnpm-workspace.yaml` as
`skills.dirs`. pnpm 12.30 ignores that list there: set `skills.dirs` in pnpm's global config
instead, where it names the directories for every project on the machine. See pnpm's
[Agent Skills](https://pnpm.io/agent-skills).

## Reviewing what an agent wrote

The agent writes both the code and the claim about it, and nothing checks that a step's text matches
its code. The [narration lint](./reference/narration-lint.md) catches part of what doesn't fit, such
as a scenario without a `When`, but not whether a step's text is true. So the report is a review
aid, not evidence. Read the
step text against the code it narrates, as the `given-js-reviewing` skill does: asking whether the
code after ``#!ts When`I insert ${euros} euros`;`` inserts that amount is quicker than reading
the test without narration.
