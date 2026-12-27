# Parameter tables

A `test.for` scenario renders as one narrated tree above a parameter table. A reader uses that
table as a decision table: one row per input combination, with its outcomes. Its rows have a name,
which `test.for` and `scenario({ rows })` both take. Under Playwright Test a loop that names each test's row
through `scenario({ row })` takes its place, as `references/playwright.md` shows, and every rule
below holds for it:

```ts
const payments = [named('a-euro-short', { euros: 1, allowed: false }), { euros: 2, allowed: true }];

test.for(payments)('Paying for a coffee', scenario({ rows: payments }), ({ euros, allowed }) => {
  When`I insert ${euros} euros`;
  const purchase = machine.pay(euros);
  Then`the purchase ${allowed ? 'is allowed' : 'is refused'}`;
  expect(purchase.allowed).toBe(allowed);
});
```

- **Rows are objects with the same keys.** The keys are the columns, and every row has them all.
  Destructure them in the body's parameter list, so each is a bare name in the substitutions. Array rows
  have no names to make columns from, so they fail the run. So does a
  `test.for` whose `scenario()` names no `rows`, or others than its own. Name them for what they are
  (`payments`), or `rows` where no word fits: `test.for(rows)('…', scenario({ rows }), …)`.
- **Step structure must not depend on row values.** Every row is shown against the step structure
  of the first case, so a step line inside an `if` on a row value fails the run. When the steps
  really differ per case, decline the merge with `scenario({ groupCases: false })`. When the cases
  are different behaviors, not one behavior narrated two ways, split them into separate scenarios.
- **Narrate what varies with a substitution that names a row key.** ``When`the drink costs ${price} euros`;``
  puts a placeholder in the step and fills the column with each case's value. Keep everything else
  the same across cases: the sentence, the `attach` labels, the term refs. To narrate an input
  derived from a row, bind it to a `const` of its own first (`const price = cupSize * 0.01;`, then
  `${price}`); it becomes a derived column. An expected outcome is a row key of its own (see the
  last rule). A varying substitution whose expression is not a bare name (`${order.total}`) can't become a
  column and fails the run.
- **Don't rebind a row key.** A substitution naming a row key must render the row's value. A body that
  assigns a new value to that name before narrating it fails the run: rename the local.
- **Narrate a value with `${literal(name)}` when its exact characters matter.** A padded or an empty
  string can't be seen otherwise. The column then shows each value with its quotes, set in a
  monospace font.
- **Format a number or a date with `${fmt(value, options)}`**, `Intl` options or a function, so the
  column shows each row's value the way the step does.
- **Word a Boolean as two phrases, not a trailing `: ${flag}`.**
  ``Then`the booking ${paid ? 'is confirmed' : 'stays pending'}`;`` shows both phrases in the step,
  true phrase first, and the column keeps `true` and `false`. The condition is a bare row key and
  both branches are string literals; any other conditional is an ordinary value. Both phrases
  complete the same sentence and word what the column's name says. A phrase doesn't change which
  rows belong in the table.
- **A column must make sense on its own.** Sometimes the outcome depends on how a varied input
  relates to a fixed one. Then the column holds the relation (`hoursLater`, `sameRoom`), not the
  varied input's raw value. `existingStart: 50` or `existingRoom: 'B'` only make sense next to a new
  booking that another step fixes in room A at hours 10 to 20. Merged tables fall into this too:
  parameterizing the value an old step text happened to name produces such columns. Arrange the
  fixed side first, so the relation has something to refer to. Whole objects as columns fail the
  same way, because a reader can't compare two printed objects at a glance. An array reads no
  better.
- **Never turn a label back into data.** The body may unpack a relation column the way its narration
  says (`sameRoom ? 'A' : 'B'` under `${sameRoom ? 'in the same room' : 'in another room'}`). It
  never maps a descriptive label to the input (`{ '40 hours later': 40 }[shift]`). Nor does a label
  column sit next to the data it describes. A case ID is not such a column, because the body never
  reads it. Either way, the report shows a claim that nothing checks against the input. A document
  is the exception, because it can't be shown as a column: make the row key a label, look the
  document up, and `attach` it, so the row shows both.
- **Contrast rows show what decides.** For each input that decides the outcome, include a row that
  changes only that input and flips the outcome. Put it at the boundary if there is one: moved 10
  hours later, a booking still shares an hour; 11 hours later, it doesn't. A table whose rows all
  have the same outcome can't show which column matters, even when another scenario has the flipped
  case. Three exceptions need no flip: a column that lists forms the rule treats alike, a flip that
  would need other steps, which stays in its own scenario, and a trivial control row (next rule).
- **Move a trivial control row out of the table.** A control row shows the case the rule isn't
  about, such as the one accepted input in a table of refusals. Cover it with a plain test instead
  when a reader would assume its outcome and it complicates the narration: it adds a Boolean saying
  whether the feature applies, an `accepted` or `refused` column, a filler value, or a `Then` that
  only applies to the other rows.
- **A complex row can carry a custom ID.** When a row's values don't say what it is for, as with a
  boundary or a named edge case, `named('touching-edges', row)` annotates it. The table then starts
  with a `case ID` column. Leave plain rows to their generated IDs, which print the row's values,
  and name the row's purpose, never a value the columns show (`start-10`). Removing Given.js unwraps
  `named(…)`.
- **A refusal is a row too.** When a table keeps accepted and refused inputs and they share the
  steps, catch the refusal after the `When`. A table of refusals alone narrates them with
  a `When` and a `Then` before the check (see [Expected errors](scenarios.md#expected-errors)).
- **Outcomes are columns, and the `Then` asserts against them.** An outcome that varies gets a row
  key of its own, each row's expected value written out. A `Then` names it and holds for every row
  (`expect(result.clashes.includes(0)).toBe(clashes)` under
  `${clashes ? 'clashes' : 'does not clash'}`). Never derive the expected value from an input,
  whether by an `if` in the body or an expression (`expect(items).toEqual(enabled ? [1, 2] : [])`):
  the reader must then evaluate it to learn each row's outcome. The main outcome gets its own column
  even when another column implies it: `settledBy: null` implies "no clash", but a reader looks for
  the clash. Columns follow the order in which the narration first shows them, so an input narrated
  in a `Given` comes before an outcome in a `Then`.
