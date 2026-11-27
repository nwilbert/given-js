# Given.js

Narrated scenarios for TypeScript and JavaScript tests, reported with
[pytest-given](https://github.com/nwilbert/pytest-given).

Given.js records given/when/then steps written as lines of their own in ordinary test bodies, with
typed values and term refs in the step text, and merges parameterized tests into one scenario with
a parameter table. It writes pytest-given's report JSON, which `pytest-given report` renders as
HTML or Markdown.

```ts
test.for([
  { euros: 1, served: false },
  { euros: 2, served: true },
])('Paying for a coffee', scenario(), ({ euros, served }) => {
  When`I pay ${euros} €`;
  const paid = machine.pay(euros);
  Then`the coffee ${served ? 'is served' : 'is refused'}`;
  expect(paid).toBe(served);
});
```

The tests stay plain Vitest tests: removing Given.js deletes the step lines and the `scenario()`
argument, and nothing else changes.

**Status:** in design. Nothing is published yet. The design is
[docs/specs/proposed/2026-11-22-typescript-integration-design.md](docs/specs/proposed/2026-11-22-typescript-integration-design.md),
and Vitest is the first runner.

## Packages

| Package            | Contents                                                              |
| ------------------ | --------------------------------------------------------------------- |
| `@given-js/core`   | Steps, recorder, grouping, glossary and the report writer. No runner. |
| `@given-js/vitest` | The Vitest adapter: `scenario`, setup file, reporter and Vite plugin. |

## Contributing

See [AGENTS.md](AGENTS.md).
