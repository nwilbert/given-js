# Parameter tables

A `test.for` scenario renders as one narrated tree above a parameter table. A reader uses that
table as a decision table: one row per input combination, with its outcomes. Its rows go through
`cases(…)`, which returns them unchanged:

```ts
test.for(cases([named('a-euro-short', { euros: 1, allowed: false }), { euros: 2, allowed: true }]))(
  'Paying for a coffee',
  scenario(),
  ({ euros, allowed }) => {
    When`I insert ${euros} euros`;
    const purchase = machine.pay(euros);
    Then`the purchase ${allowed ? 'is allowed' : 'is refused'}`;
    expect(purchase.allowed).toBe(allowed);
  },
);
```

- **Rows are objects with the same keys.** The keys are the columns, in the first row's order.
  Destructure them in the body's parameter list, so each is a bare name in the holes.
- **Step structure must not depend on row values.** A step line inside an `if` on a row value fails
  grouping. When the steps really differ per case, decline the merge with
  `scenario({ groupCases: false })`. When the cases are different behaviors, split them into
  separate scenarios.
- **Narrate what varies with a hole that names a row key.** ``When`the drink costs ${price} euros`;``
  puts a placeholder in the step and fills the column with each row's value. Keep everything else
  the same across rows: the sentence, the `attach` labels, the term refs. To narrate a value derived
  from a row, bind it to a `const` first and narrate that; it becomes a derived column. A hole whose
  expression is not a bare name (`${order.total}`) can't become a column and fails grouping when it
  varies.
- **Narrate a value with `literal(name)` when its exact characters matter.** A padded or an empty
  string can't be seen otherwise.
- **Format a number or date with `fmt(value, options)`**, `Intl` options or a function, so the
  column shows each row's value the way the step does.
- **Word a Boolean as two phrases, not a trailing `: ${flag}`.**
  `${paid ? 'is confirmed' : 'stays pending'}` shows both phrases, true phrase first, and the column
  keeps `true` and `false`. The test is a bare row key and both branches are string literals.
- **A column must make sense on its own.** When the outcome depends on how a varied input relates
  to a fixed one, the column holds the relation (`hoursLater`, `sameRoom`), not the raw value.
  Whole objects as columns read badly: a reader can't compare two printed objects at a glance.
- **Never turn a label back into data.** The body never maps a descriptive label to the input
  (`{ '40 hours later': 40 }[shift]`). A document is the exception, because it can't be a column:
  look it up by a label column and `attach` it.
- **Contrast rows show what decides.** For each input that decides the outcome, include a row that
  changes only that input and flips the outcome, at the boundary if there is one.
- **Move a trivial control row out of the table** when a reader would assume its outcome and it
  complicates the narration.
- **A complex row can carry a custom ID.** `named('touching-edges', row)` adds a `case ID` column.
  Name the row's purpose, never a value the columns show. Removing Given.js unwraps it.
- **Outcomes are columns, and the `Then` asserts against them.** An outcome that varies gets a row
  key of its own, each row's expected value written out. Never derive the expected value from an
  input in the body: the reader must then evaluate it to learn each row's outcome.
