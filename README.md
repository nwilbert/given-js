# Given.js

Narrated scenarios for TypeScript and JavaScript tests, reported with
[pytest-given](https://github.com/nwilbert/pytest-given).

Given.js records given/when/then steps written as lines of their own in ordinary test bodies, with
typed values and term refs in the step text, and merges parameterized tests into one scenario with
a parameter table. It writes pytest-given's report JSON, which `pytest-given report` renders as
HTML or Markdown.

```ts
test.for(
  cases([
    { euros: 1, served: false },
    { euros: 2, served: true },
  ]),
)('Paying for a coffee', scenario(), ({ euros, served }) => {
  When`I pay ${euros} €`;
  const paid = machine.pay(euros);
  Then`the coffee ${served ? 'is served' : 'is refused'}`;
  expect(paid).toBe(served);
});
```

The tests stay plain Vitest tests: removing Given.js deletes the step lines and the `scenario()`
argument, unwraps `cases(…)`, and nothing else changes.

**Status:** in development. Nothing is published yet. Under Vitest, recording, parameter tables,
shared `Given` steps from `beforeAll` hooks, term refs resolved against a Markdown glossary, with
a typed module of term handles generated from it, or against a glossary declared in code, merged
shards, and the authoring and reviewing skills work. The design is
[docs/specs/2026-11-22-typescript-integration-design.md](docs/specs/2026-11-22-typescript-integration-design.md),
and Vitest is the first runner. Stories come later, with
[a spec of their own](docs/specs/proposed/2026-12-04-typescript-stories-design.md).

## Using it

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given' })],
});
```

A run then writes `reports/given/report.json` (or the directory in `GIVEN_OUTPUT`), and
`pytest-given report reports/given/report.json` renders it. Without an output, nothing is
written. [examples/coffeeshop](examples/coffeeshop/coffeeshop.test.ts) shows every authoring form,
with the report it writes beside it, and [examples/table-glossary](examples/table-glossary/table-glossary.test.ts)
names glossary terms through the [`Pg` module](examples/table-glossary/pg.generated.ts) the plugin
generates from its `GLOSSARY.md`. `npx given glossary` writes that module without a test run, and
`npx given glossary --check` fails in CI when the committed copy is stale. Run the check before
the tests, which regenerate the module first, and leave the module out of your formatter's reach
(`*.generated.*` in `.prettierignore`), or the plugin rewrites the formatted file at every run.
[examples/hotel-booking](examples/hotel-booking/hotel-booking.test.ts) declares its glossary in
code instead, in [language.ts](examples/hotel-booking/language.ts), which the plugin's
`glossary: { module: 'language.ts' }` registers. Rendering needs a pytest-given that reads report
schema v1, which is not released yet.

A config with several Vitest projects records one per run: `vitest --project <name>` writes
`<output>/<name>/report.json` (the name made a plain directory name), and without `--project` the
run fails as it starts. Sharded runs write no report of their own; `vitest --merge-reports <dir>`
writes the one an unsharded run would, and with several projects takes `--project <name>` too.

`npx given skills install` puts Given.js's authoring and reviewing skills for coding agents into
`.claude/skills` (`--dest` names another directory, `--check` reports drift).

## Packages

| Package            | Contents                                                              |
| ------------------ | --------------------------------------------------------------------- |
| `@given-js/core`   | Steps, recorder, grouping, glossary and the report writer. No runner. |
| `@given-js/vitest` | The Vitest adapter: `scenario`, runner, reporter and Vite plugin.     |

## Contributing

See [AGENTS.md](AGENTS.md).
