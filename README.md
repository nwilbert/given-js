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

## Getting started

Given.js needs Node.js 22.12 or later and Vitest 5.1 or later. Once it is published:

```bash
npm install --save-dev @given-js/vitest
```

Add the plugin to the Vitest config, with the directory the report goes in:

```ts
// vitest.config.ts
import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [given({ output: 'reports/given', title: 'Coffee Shop' })],
});
```

A run then writes `reports/given/report.json`. `GIVEN_OUTPUT=<dir>` sets the directory for one run
instead, and without either, nothing is written. pytest-given 0.7.0 or later renders the report,
run here through [uv](https://docs.astral.sh/uv/) without installing it:

```bash
uvx pytest-given report reports/given/report.json            # HTML
uvx pytest-given report reports/given/report.json --format md
```

With `formats: ['html']` in the plugin's options (or `GIVEN_FORMATS=html,md`), the plugin renders
next to `report.json` itself, through `uvx pytest-given report`: the pytest-given release Given.js
was tested with, and its dependencies as uploaded by then, so a release published since never runs
in your build. `GIVEN_REPORT_COMMAND` names another command, such as `pytest-given report` where
pytest-given is installed; quote a part that contains spaces
(`"C:\Program Files\uv\uvx.exe" pytest-given report`). On Windows, Node.js starts no `.cmd`
launcher such as `npx` by itself, so run one through `cmd /c` (`cmd /c npx pytest-given report`).
`cmd` reads the report's path as part of its own command line, so keep `&`, `|`, `^` and `%` out
of the project's path and the output directory. When rendering fails, the run warns and keeps the
JSON.

A report holds each failure as the run reported it: the error message, the diff, and the source
line of every stack frame, a frame outside the project under its absolute path. Mind that before
publishing a report a CI run wrote: a secret in an assertion's message ends up in it.

If your ESLint config uses `no-unused-expressions`, turn on its `allowTaggedTemplates` option: a
step is a tagged template standing as a statement of its own.

## Writing scenarios

A test becomes a scenario with `scenario()` among its arguments, and narrates itself with step
lines. A step opens when its line runs and lasts until the next step opens, so the statements
between two steps are the first step's code:

```ts
import { expect, test } from 'vitest';
import { attach, scenario, Then, When } from '@given-js/vitest';

test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.buy();
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
  attach('Machine state', machine);
});
```

- **Values in step text** are holes of the template, and the report shows them highlighted.
  `fmt(price, { minimumFractionDigits: 2 })` formats one, and `literal(name)` shows its exact
  characters.
- **Setup narrates too.** A `Given` in a `beforeEach` hook or a `test.extend` fixture records in each
  test it runs for. A `Given` in a `beforeAll` hook is recorded once and leads every scenario of its
  `describe` block.
- **An expected error** is ``When`…`.Then`…`;``: the `then` is recorded only when the `when` closes
  without an error.
  ```ts
  When`a customer tries to buy a coffee`.Then`the machine reports it is sold out`;
  expect(() => machine.buy()).toThrow('sold out');
  ```
- **Helpers** narrate themselves with `When.helper('I insert {amount} coins', (amount) => …)`: each
  call is a step of its own.
- **Vitest's own modifiers work as usual:** `test.skip`, `test.only`, `test.todo`, and `test.fails`,
  which reports an expected failure.

[examples/coffeeshop](examples/coffeeshop/coffeeshop.test.ts) shows every authoring form, with the
report it writes beside it. [examples/coffeeshop-js](examples/coffeeshop-js/coffeeshop.test.js) is
the same suite in plain JavaScript.

## Parameter tables

A `test.for` scenario takes its rows through `cases(…)`, and its cases merge into one scenario
with a parameter table, as in the first example. A hole naming a row key becomes a column, and a
Boolean written as two phrases, `${served ? 'is served' : 'is refused'}`, shows both.
`named('a-euro-short', row)` gives a row a case ID of its own. `cases` and `named` return what they
are given, so removing Given.js unwraps them.

Cases whose steps differ can't share one tree: `scenario({ groupCases: false })` reports one
scenario per case instead. A table that would misrepresent its cases, such as a step whose text
varies without naming a row key, fails the run and says how to fix it, following pytest-given's
[grouping rules](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md).

## Glossaries

A glossary declares the terms your scenarios speak, and step text references them as term refs,
which the report links to their definitions.

**A Markdown glossary** stays the one humans and agents read, and the plugin generates a typed
module of term handles from it:

```ts
given({
  output: 'reports/given',
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/pg.generated.ts' },
});
```

```ts
import { Pg } from './pg.generated.ts';

When`${Pg.Guest} ${Pg.book.s} the ${Pg.Room.l}`;
```

A misspelled term is then a type error, and hovering a handle shows its definition. `.l` is the
lowercase form, `.s` the plural or verb -s, and `Pg.person('people')` any other wording.
`format: 'paragraph'` reads `**Term**:` paragraphs instead of tables.

The plugin rewrites the module when Vitest starts and when the glossary changes. `npx given glossary`
writes it without a test run, and `npx given glossary --check` fails when the committed copy is
stale: run the check in CI before the tests, which regenerate the module first. Leave the module
out of your formatter's reach (`*.generated.*` in `.prettierignore`), or the plugin rewrites the
formatted file at every run. See [examples/table-glossary](examples/table-glossary/table-glossary.test.ts).

**A code glossary** declares its terms in a module, which the plugin registers with
`glossary: { module: 'tests/language.ts' }`:

```ts
import { glossary } from '@given-js/vitest';

export const pg = glossary();
export const Guest = pg.actor('Guest', 'Person booking accommodation.', { avoid: ['Customer'] });
export const Room = pg.workObject('Room', 'A bookable hotel room.');
```

See [examples/hotel-booking](examples/hotel-booking/hotel-booking.test.ts) and its
[language.ts](examples/hotel-booking/language.ts).

## Projects and shards

A config with several Vitest projects records one per run: `vitest --project <name>` writes
`<output>/<name>/report.json` (what a file name cannot hold percent-encoded), and without `--project` the
run fails as it starts. Sharded runs write no report of their own; `vitest --merge-reports <dir>`
writes the one an unsharded run would, and with several projects takes `--project <name>` too, so
one directory of blobs gives each project's report:

```bash
vitest run --project unit --shard=1/2 --reporter=blob --outputFile=blobs/unit-1.json
vitest run --project unit --shard=2/2 --reporter=blob --outputFile=blobs/unit-2.json
vitest run --merge-reports blobs --project unit    # writes reports/given/unit/report.json
```

## Agent skills

`npx given skills install` puts two skills for coding agents into `.claude/skills`:
`given-js-authoring`, for writing scenarios and glossary terms, and `given-js-reviewing`, for
checking step text against the code it narrates. `--dest` names another directory, and `--check`
reports drift after an upgrade. For reading, citing and comparing reports, pytest-given's own
skills work on Given.js's report as on any other.

## Coming from pytest-given

| pytest-given                                     | Given.js                                                      |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `@scenario('Title', tags=[…])`                   | `test('Title', scenario({ tags: […] }), () => …)`             |
| `@pytest.mark.parametrize` + `pytest.param(id=)` | `test.for(cases([named('id', { … }), { … }]))`                |
| `@scenario(..., group_parametrized=False)`       | `scenario({ groupCases: false })`                             |
| `@scenario(Template('… {col} …'))`               | `'… $col …'`, Vitest's own title placeholder                  |
| `with given(t'… {x} …'):`                        | ``Given`… ${x} …`;`` and then the step's statements           |
| `when_then(w, t)` + `pytest.raises`              | ``When`…`.Then`…`;`` and then `expect(() => …).toThrow()`     |
| a fixture + `@given('label')`                    | a `Given` step in `beforeEach`, `beforeAll` or a test fixture |
| `@when(Template('I insert {amount}'))`           | `When.helper('I insert {amount}', (amount) => …)`             |
| `g['Guest']`, `.l`, `.s`, `g['x']('other')`      | `Pg.Guest`, `.l`, `.s`, `Pg.x('other')`                       |
| `attach(label, content)`                         | `attach(label, content)`                                      |
| `pytest-given skills install`                    | `npx given skills install`                                    |

## Packages

| Package            | Contents                                                                        |
| ------------------ | ------------------------------------------------------------------------------- |
| `@given-js/core`   | Steps, recorder, grouping, glossary and the report writer. No runner.           |
| `@given-js/vitest` | The Vitest adapter: `scenario`, runner, reporter, Vite plugin, `given` command. |

## Contributing

See [AGENTS.md](AGENTS.md).
