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

`GIVEN_OUTPUT=<dir>` sets the directory for one run instead. Without either, nothing is written,
but the run still builds the report, so a [refused parameter table](../narration/parameter-tables.md#refused-forms)
fails it either way. `title` names the report. With several Vitest projects, or with shards, see
[Projects & shards](./projects-and-shards.md).

The report holds the scenarios by the path of their test file, and a file's in the order they are
declared, so every run of the same tests lists them alike, whichever file Vitest finished first.

## Rendering

pytest-given 0.7.0 or later renders the report. Run it through [uv](https://docs.astral.sh/uv/)
without installing it:

```bash
uvx pytest-given report reports/given/report.json -o reports/given/report.html
uvx pytest-given report reports/given/report.json -o reports/given/report.md
```

The extension after `-o` picks the format. Without `-o`, pytest-given writes the HTML to
`given-report/report.html` and prints the Markdown.

A Markdown report committed beside the tests shows in a pull request's diff how their narration
changed. Render it with `--no-lines`, which leaves the line number out of the test named under each
scenario's heading, so that moving a test changes nothing in it.

`pytest-given report` takes more options for the HTML report:

- **`--source-link`** links each scenario to its file and line: `vscode`, `cursor`, `zed`,
  `github`, or a URL template of your own. Run the command from the project's root, since a local
  link joins the report's relative paths to the working directory. pytest-given's
  [Source links](https://nwilbert.github.io/pytest-given/latest/configuration/source-links/) page
  lists the presets and the template's variables.
- **`--theme`** picks the colour scheme the report opens in: `light`, `dark` or `auto`.
- **`--report-url`** overrides the report's public URL, which the citations it copies use.

With `formats: ['html']` in the plugin's options, or `GIVEN_FORMATS=html,md`, the plugin renders
next to `report.json` itself, through [uv](https://docs.astral.sh/uv/). It runs the pytest-given
release Given.js was tested with, and Given.js ships a lock of it and its dependencies: uv refuses a
package whose hash differs, so a release published since never runs in your build. When rendering fails, the run warns and keeps the JSON. It renders
without the options above; for those, run `pytest-given report` yourself.

`GIVEN_REPORT_COMMAND` names another command, such as `pytest-given report` where pytest-given is
installed. Quote a part that contains spaces:

```bash
GIVEN_REPORT_COMMAND='"C:\Program Files\uv\uvx.exe" pytest-given report'
```

On Windows, Node.js starts no `.cmd` launcher such as `npx` by itself, so run one through `cmd /c`
(`cmd /c npx pytest-given report`). `cmd` reads the report's path as part of its own command line,
so keep `&`, `|`, `^` and `%` out of the project's path and the output directory.

## Where the report is published

`reportUrl` stores the URL where the published report lives. pytest-given's
[citations](https://nwilbert.github.io/pytest-given/latest/guide/citations/) recognize links into
the report by it.

## Failures and secrets

A report holds each failure as the run reported it: the error message, the diff, and the source
line of every stack frame, a frame outside the project under its absolute path. Mind that before
publishing a report a CI run wrote: a secret in an assertion's message ends up in it.
