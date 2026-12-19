---
title: Plugin options
---

# Plugin options

The [Playwright reporter](../playwright.md#options) takes these options too.

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Coffee Shop' })],
});
```

| Option      | Environment variable           | Default                  |                                                                                                                                                       |
| ----------- | ------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `output`    | `GIVEN_OUTPUT`                 | none: nothing is written | The directory `report.json` goes in. See [Producing reports](../reports/producing-reports.md).                                                        |
| `title`     |                                | none                     | The report's title.                                                                                                                                   |
| `formats`   | `GIVEN_FORMATS` (`html,md`)    | none                     | Also render the report as `'html'` or `'md'` next to `report.json`, through pytest-given. See [Rendering](../reports/producing-reports.md#rendering). |
| `glossary`  |                                | none                     | The glossary term refs resolve against (below).                                                                                                       |
| `reportUrl` |                                | none                     | Where the published report lives, which pytest-given's citations recognize links by.                                                                  |
| `locale`    |                                | `en-US`                  | The locale `fmt`'s `Intl` options use.                                                                                                                |
| `lint`      | `GIVEN_LINT` (`true`, `false`) | off                      | The narration lint: `{ enabled, rules, ignore }`. See [Narration lint](./narration-lint.md).                                                          |

An environment variable sets its option for one run: when it is set, it takes the option's place.

`formats` needs [uv](https://docs.astral.sh/uv/getting-started/installation/) 0.10 or later on the PATH.
`PYTEST_GIVEN_COMMAND` names another command that runs pytest-given; see
[Which pytest-given runs](../reports/producing-reports.md#which-pytest-given-runs).

## `glossary`

A Markdown file, or a module that declares the glossary in code, not both. Paths are relative to
Vitest's root.

**A Markdown glossary**, `{ file, format, … }`:

| Field              |          |                                                                                |
| ------------------ | -------- | ------------------------------------------------------------------------------ |
| `file`             | required | The Markdown file.                                                             |
| `format`           | required | `'table'` for GFM pipe tables, `'paragraph'` for `**Term**:` paragraphs.       |
| `termColumn`       | `0`      | A table's term column: a 0-based index or a header name.                       |
| `definitionColumn` | `1`      | A table's definition column.                                                   |
| `kindColumn`       | none     | A table's kind column, read only when named.                                   |
| `avoidColumn`      | none     | A table's column of avoided words.                                             |
| `generate`         | none     | The module of term handles to generate: a `.ts`, `.mts`, `.js` or `.mjs` path. |
| `handle`           | `Pg`     | The name of the object the generated module exports.                           |

**A code glossary**, `{ module }`: the module that exports the suite's `glossary()`.

See [Glossary](../narration/glossary.md).
