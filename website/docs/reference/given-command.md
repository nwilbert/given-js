---
title: The given command
---

# The `given` command

`@given-js/vitest` and `@given-js/playwright` both install a `given` command, the same one: a
project that installs both adapters gets it once, whichever of the two its package manager links.
Run it from the project, with `npx given` or your package manager's equivalent. It exits 0 on
success, 1 when `--check` finds a difference, and 2 on a usage error or any other failure, such as a
config that fails to load or has no `glossary.generate`.
`given report`, `citations` and `delta` exit as pytest-given does.

## `given glossary`

```bash
given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]
```

Writes the module of term handles that the `glossary.generate` option names, from the Markdown
glossary, without a test run. It reads the option where a run does:

- **Vitest:** from the plugin's options, in the Vitest config, which it loads as `vitest` would.
  `--configLoader` is Vitest's own option of that name. The command takes it only where the project
  installs `@given-js/vitest`, and refuses it when it reads no Vitest config.
- **Playwright:** from the options of the `@given-js/playwright/reporter` entry in the Playwright
  config. Playwright offers no way to load its config to another program, so Node imports it, a
  TypeScript config with Node's type stripping: one that needs Playwright's own transform, such as a
  CommonJS config that reads `__dirname`, fails to load.

Without `--config`, it reads the config that each runner whose adapter the project installs finds
by itself in the working directory, as the runner would (`vitest.config.*` or `vite.config.*`,
`playwright.config.*`), and skips those that use no Given.js, a Vitest config without the
`given()` plugin or a Playwright config without the reporter, and those whose glossary generates
no module, unless none does. `--config` names one, of the runner its name starts with (`vitest`, `vite` or `playwright`),
or else of the only adapter the project installs.

Each adapter's module imports its term handles from that adapter, so a project with both gives each
runner a module of its own: `given glossary` refuses two configs that generate the same one.

`--check` writes nothing and fails when the committed module is stale. Run it in CI before the
tests, which regenerate the module first. See [The generated module](../narration/glossary.md#the-generated-module).

## `given skills install`

```bash
given skills install [--dest <dir>] [--check]
```

Copies the [agent skills](../ai-agents.md#agent-skills) the adapters ship into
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
