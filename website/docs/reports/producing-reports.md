---
title: Producing reports
---

# Producing reports

Given.js writes `report.json`, the report pytest-given's language-neutral
[JSON schema](https://nwilbert.github.io/pytest-given/latest/json-schemas/) defines.
pytest-given renders it as HTML or Markdown, and builds delta reports and citations from it.

## `report.json`

The plugin writes the report into the directory its `output` option names:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Coffee Shop' })],
});
```

`GIVEN_OUTPUT=<dir>` sets the directory for one run instead, over the option. Without either,
nothing is written, but the run still builds the report, so a [refused parameter table](../narration/parameter-tables.md#refused-forms)
fails it either way. `title` names the report. With several Vitest projects, or with shards, see
[Projects & shards](./projects-and-shards.md).

The report holds the scenarios by the path of their test file, and a file's in the order they are
declared, so every run of the same tests lists them alike, whichever file Vitest finished first.

The [images](../narration/attachments.md#where-images-are-stored) that tests attach lie beside it, in
`report.json.attachments/`. Move and publish the two together.

## Rendering

pytest-given renders the report, and `npx given report` runs it through uv. Install
[uv](https://docs.astral.sh/uv/getting-started/installation/) 0.10 or later first, on every machine that renders,
CI included (on GitHub Actions, with [`astral-sh/setup-uv`](https://github.com/astral-sh/setup-uv)).
uv fetches pytest-given, and a Python if there is none.

```bash
npx given report reports/given/report.json -o reports/given/report.html
npx given report reports/given/report.json -o reports/given/report.md
```

The extension after `-o` picks the format. Without `-o`, pytest-given writes the HTML to
`given-report/report.html` and prints the Markdown.

A Markdown report committed beside the tests shows in a pull request's diff how their narration
changed. Render it with `--no-lines`, which leaves the line number out of the test named under each
scenario's heading, so that moving a test changes nothing in it.

`given report` takes every option of `pytest-given report`. For the HTML report, these are among them:

- **`--source-link`** links each scenario to its file and line: `vscode`, `cursor`, `zed`,
  `github`, or a URL template of your own. Run the command from the project's root, since a local
  link joins the report's relative paths to the working directory. pytest-given's
  [Source links](https://nwilbert.github.io/pytest-given/latest/configuration/source-links/) page
  lists the presets and the template's variables.
- **`--theme`** picks the colour scheme the report opens in: `light`, `dark` or `auto`.
- **`--embed-attachments`** puts attached images into the page instead of a folder beside it, so that
  it travels as one file.
- **`--report-url`** overrides the report's public URL, which the citations it copies use.

With `formats: ['html']` in the plugin's options, or `GIVEN_FORMATS=html,md` for one run, over the
option, the plugin renders next to `report.json` itself, also through uv. When rendering fails, or
uv is missing, the run warns and keeps the JSON, as it does for an unknown format in
`GIVEN_FORMATS`. It renders without the options above; for those,
run `npx given report` yourself.

## Which pytest-given runs

By default, `formats` and `npx given report`, `citations` and `delta` run the pytest-given release
that your Given.js release was tested with. `PYTEST_GIVEN_COMMAND` names another command that runs
pytest-given, in place of that one.

**Locked, the default.** Given.js ships a lock of pytest-given and all its Python dependencies, each
by version and hash. uv refuses a package that differs, so a malicious release published since
cannot run on your machine or in your CI. Security fixes and new pytest-given features arrive with a
Given.js release.

**Latest.** To have them without waiting for one, let uv pick the newest releases:

```bash
PYTEST_GIVEN_COMMAND='uvx --exclude-newer 7days pytest-given@latest'
```

This gives up the lock: what runs is whatever was published, unchecked by Given.js. Keep
`--exclude-newer 7days`, which holds back every release younger than a week, pytest-given's own
included, since a malicious release is often found and pulled within days. A newer pytest-given can
also stop reading the reports of your Given.js release; it then refuses the report and says which
schema version it reads.

**Your own.** Name any other command the same way, such as `pytest-given` where 0.8.0 or later is
installed, or one that installs from your company's package index: the locked one downloads from PyPI
whatever index uv is configured with. Quote a part that contains spaces:

```bash
PYTEST_GIVEN_COMMAND='"C:\Program Files\uv\uvx.exe" pytest-given'
```

On Windows, Node.js starts no `.cmd` launcher such as `npx` by itself, so run one through `cmd /c`
(`cmd /c npx pytest-given`). `cmd` reads the report's path as part of its own command line,
so keep `&`, `|`, `^` and `%` out of the project's path and the output directory.

## Where the report is published

`reportUrl` stores the URL where the published report lives. pytest-given's
[citations](https://nwilbert.github.io/pytest-given/latest/guide/citations/) recognize links into
the report by it.

## Failures and secrets

A report holds each failure as the run reported it: the error message, the diff, and the source
line of every stack frame, a frame outside the project under its absolute path. Outside the project,
only JavaScript and TypeScript files show their source line. Mind that before publishing a report a
CI run wrote: a secret in an assertion's message ends up in it.
