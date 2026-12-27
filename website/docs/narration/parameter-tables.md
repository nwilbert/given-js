---
title: Parameter tables
---

# Parameter tables

A `test.for` scenario's cases merge into one scenario with a parameter table. The report shows the
steps once, and a reader uses the table as a decision table: one row per input combination, with
its outcomes. Under Playwright, a [loop](../playwright.md#parameter-tables) takes the place of `test.for`.

## Rows

Give the rows a name, and pass them to `test.for` and to `scenario({ rows })`, since Vitest doesn't tell
Given.js which row a case runs with:

```ts
const payments = [named('a-euro-short', { euros: 1, allowed: false }), { euros: 2, allowed: true }];

test.for(payments)('Paying for a coffee', scenario({ rows: payments }), ({ euros, allowed }) => {
  When`I insert ${euros} euros`;
  const purchase = machine.pay(euros);
  Then`the purchase ${allowed ? 'is allowed' : 'is refused'}`;
  expect(purchase.allowed).toBe(allowed);
});
```

- **Rows are objects with the same keys.** The keys are the columns. Destructure them in the body's
  parameter list, so each is a bare name in the substitutions. Array rows have no names to make columns
  from, so they fail the run.
- **Name the same rows twice.** A `test.for` whose `scenario()` names no `rows`, or others than its own,
  fails the run, naming its line. `#!ts const rows = […]` makes it `#!ts scenario({ rows })`.
- **`#!ts named('case-id', row)` gives a row a case ID.** The table then starts with a `case ID` column.
  Name the row's purpose, such as `touching-edges`, never a value the columns already show. Rows
  without one get generated IDs, which only repeat their values.

To take Given.js out, you delete the `scenario(…)` argument and unwrap `named(…)`, which returns the
row it is given.

## Grouping

Anything that differs between cases becomes a column:

- a substitution naming a row key, which shows a placeholder in the step;
- a [Boolean phrase pair](./step-text.md#boolean-phrases) on a row key, which shows both phrases;
- an attachment whose content differs, headed by its label.

To narrate an input derived from a row, bind it to a `const` of its own first
(`const price = cupSize * 0.01;`, then `${price}`): it becomes a derived column. Columns appear in
the order the narration first shows them, so inputs come before outcomes. A value whose exact
characters matter, such as a padded string, goes through [`literal`](./step-text.md#substitutions), and the
column then shows it with its quotes.

The scenario's status, and the status column a table gets when its cases differ, follow
pytest-given's
[grouping rules](https://nwilbert.github.io/pytest-given/latest/guide/parametrized/#grouping).

## Scenario titles

A title names row keys with Vitest's own `$name` placeholder, so it reads the same with and
without Given.js. It takes [term refs](./glossary.md#term-refs) as any title does:

```ts
const cups = [{ cupSize: 200 }, { cupSize: 300 }];

test.for(cups)(
  `The ${terms.barista} brews a $cupSize ml cup`,
  scenario({ rows: cups }),
  ({ cupSize }) => {
    // …
  },
);
```

A constant in the title, such as `${MAX}`, is text. Put a word or a sign of your own between it and a
`$name`: where Given.js can't tell the two apart, each case is a scenario of its own, and the run warns.

## Declining the merge

Grouping only works when every case has the same steps, with different values. If the steps really
differ from case to case, add `#!ts scenario({ groupCases: false })`: each case is then its own scenario,
titled as Vitest names it, without a parameter table. When the cases are different behaviors rather
than one behavior narrated two ways, split them into separate scenarios instead.

## Refused forms

Some ways of writing a `test.for` scenario would make the merged scenario show the wrong text.
Given.js refuses them: the run fails and says how to fix it, following pytest-given's
[grouping rules](https://github.com/nwilbert/pytest-given/blob/main/docs/specs/2026-08-14-parametrized-case-columns-design.md).

| Refused                                                                | Fix                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| A step line inside an `if` on a row value, so the cases' steps differ  | `#!ts scenario({ groupCases: false })`, or separate scenarios |
| A varying substitution that isn't a bare name, like `${order.total}`   | Bind it to a `const` first and use that name                  |
| A substitution naming a row key after the body assigned it a new value | Give the new value a new name                                 |
| A step whose text varies without naming a row key                      | Put the varying part in a substitution that names a row key   |
| A step whose `attach` labels differ between cases                      | Keep the labels the same, and let only the content differ     |
| A title placeholder with a property path, like `$order.total`          | Give the value a row key of its own                           |
