---
title: The given command
---

# The `given` command

`@given-js/vitest` installs a `given` command. Run it from the project, with `npx given` or your
package manager's equivalent. It exits 0 on success, 1 when `--check` finds drift, and 2 on a usage
error or any other failure, such as a config that fails to load or has no `glossary.generate`.
`given report`, `citations` and `delta` exit as pytest-given does.

## `given glossary`

```bash
given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]
```

Writes the module of term handles that the plugin's `glossary.generate` names, from the Markdown
glossary, without a test run. It reads the Vitest config as `vitest` would: `--config` names
another config file, and `--configLoader` is Vitest's own option of that name.

`--check` writes nothing and fails when the committed module is stale. Run it in CI before the
tests, which regenerate the module first. See [The generated module](../narration/glossary.md#the-generated-module).

## `given skills install`

```bash
given skills install [--dest <dir>] [--check]
```

Copies the [agent skills](../ai-agents.md#agent-skills) the package ships into
`.claude/skills`, or into the directory `--dest` names. Reinstalling overwrites them.

`--check` copies nothing and fails when the installed skills differ from the package's, for a CI
guard after an upgrade.

## `given report`, `given citations` and `given delta`

```bash
given report reports/given/report.json -o reports/given/report.html
given citations check docs/*.md --report reports/given/report.json
given delta before.json after.json
```

Run pytest-given's commands of the same names with the arguments as written: they
[render a report](../reports/producing-reports.md#rendering), check or update a document's
[citations](https://nwilbert.github.io/pytest-given/latest/guide/citations/), and
[compare two reports](https://nwilbert.github.io/pytest-given/latest/delta-report/). `--help` after
one lists its options. They need [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.10 or later, and
run the pytest-given release Given.js was tested with unless `PYTEST_GIVEN_COMMAND` names another;
see [Which pytest-given runs](../reports/producing-reports.md#which-pytest-given-runs).
