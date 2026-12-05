# Writing scenarios

When you mark a test with `scenario()`, the goal is a report that reads as a truthful behavioral
spec.

```ts
test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.buy();
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
});
```

A step is a statement of its own. It opens when its line runs and stays open until the next step
opens or the test, hook or helper that opened it ends. The statements in between are the step's
code. Only a test with `scenario()` is in the report.

## What to mark

- **Convert behavior, not plumbing.** Mark tests that assert a rule, such as a calculation, a
  validation or a dispatch decision. Leave trivial getters, constructors and round-trips as plain
  tests. They add noise to the report, not behavior.
- **One scenario per rule, not per branch.** Write the title the way the report's readers know the
  rule: as a call they make, as an outcome they see, or as a part the glossary names. Then mark a
  test that proves that title. If several tests prove the rule, pick the one whose `When` calls the
  deciding code most directly. Leave the edge cases as plain tests. A user-visible rule you add or
  change needs its scenario, or the report never shows it.
- **Each layer narrates what it decides.** A caller's scenario states only what the caller decides:
  the inputs it passes, how it handles a failure, what it writes. Callers of a shared function don't
  each repeat its rule. A rule decided deep inside the code may still be narrated in a unit test of
  that code, but then another scenario must run the system through the same code and show its effect
  for at least one input.
- **Sibling scenarios of one rule are one table.** Merge sibling scenarios into one `test.for`
  scenario (read [parameter-tables.md](parameter-tables.md) first) when they share their steps and
  vary one arrangement, or when their titles negate each other. Before you merge or delete a
  scenario, keep every assertion only it made, or name the scenario that still makes it.

## Scenario titles

Readers scan titles first, often without the steps: in the report's list, in Markdown headings, in
a diff.

- **A title states the rule** in plain words and the present tense: subject, verb, outcome. A reader
  must understand it without its steps. Aim for 60 to 70 characters and move detail into the steps.
- **A title is a heading.** Use sentence case and no trailing period. Steps stay lowercase, because
  each continues its keyword's sentence. Leave status out of the title; `test.fails` and
  `test.skip` show in the report.
- **Don't format unless asked.** Put a code identifier in a code span; leave bold and italic to the
  user. Titles and steps render `**bold**`, `*italic*` and `` `code` ``.
- **Statements only.** No questions. A table's title states the rule its rows decide; it doesn't
  list the rows.
- **No implementation words.** Error class names, function arguments and internal flags belong in
  the steps. Name a domain concept with its glossary term, and propose a missing term to the user
  rather than adding it yourself.
- **Two titles never state the same rule.** Keep the scenario on the test that proves the title,
  and give the other test a title that names what its own layer decides, or remove its
  `scenario()` and its steps.
- **A `test.for` title names row keys with Vitest's own `$name`** (`'Brew a $cupSize ml cup'`), so
  the title reads the same with and without Given.js. Title tokens in braces are Given.js's:
  `{flag:true phrase|false phrase}`, `{@Term}`, `{@Term.l}`, `{@Term.s}`, `{@Term:other form}`.

## Phase structure

- **Every step maps to code that matters.** `Given` arranges, `When` performs the one call under
  test, and `Then` asserts its result. A step line with no code after it is a lie in the report,
  so delete it.
- **Put the call under test after `When`, not inside the `Then`'s assertion.** Write
  ``When`I check out`; const total = cart.checkout();`` and then
  ``Then`the total is ${total}`; expect(total).toBe(12);``, not
  ``Then`…`; expect(cart.checkout()).toBe(12);``.
- **One outcome per `Then`.** When an action has two independent outcomes, such as a return value
  and a state change, give each its own `Then`. A `Then` text that needs an "and" is two steps.
- **When building the object is the action under test, `When` builds it** and `Given` shows only
  the input.
- **Two phases are fine when honest.** A check of a static property of the arranged state needs no
  `When`.
- **Steps do not nest in a body.** Each step line closes the one before it. A helper that narrates
  below its caller's step does it through `When.helper` (below).

## Arrangement

- **Show the arrangement as a `Given`.** When the action uses a constant or a value built on the fly,
  bind it after a `Given` line. Don't pass it as a literal into the `When` or the assertion.
  Setup calls that change state are arrangement too. A scenario with two `When` steps usually hides
  an arrangement in the first one.
- **Setup in hooks narrates too.** A `Given` in `beforeEach` or in a `test.extend` fixture records
  in each test it runs for. A `Given` in `beforeAll` is recorded once and leads every scenario of
  its `describe` block, outermost block first. Only `Given` steps are allowed before the body; a step
  in `afterEach`, `afterAll`, `onTestFinished` or a fixture's teardown raises, and one in `aroundEach`
  records nothing.
- **Decide a fixture's `Given` by what it holds.** A domain value the scenario is about is
  arrangement; infrastructure (a temp directory, a connection) stays unnarrated.
- **Attach the concrete artifact a step can only describe.** `attach(label, content)` attaches to
  the open step: a string as text, anything else as JSON. An input document goes on the `Given` that
  arranges it, an output document on the `Then` that checks it. Attach documents, not object dumps,
  and attach content that is the same on every run: a timestamp or a generated ID shows the scenario
  as changed in every delta report.

## Expected errors

- **Narrate an expected error with ``When`…`.Then`…`;``.** The `when` holds the call and its check;
  the `then` is recorded only when the `when` closes without an error:
  ```ts
  When`a customer tries to buy a coffee`.Then`the machine reports it is sold out`;
  expect(() => machine.buy()).toThrow('sold out');
  ```
  Write the `then` as a real outcome that names what the error reports, and pin it: a `toThrow`
  argument only a message with that detail passes.
- **When whether it throws is the outcome, catch the error after the `When`** and assert it like any
  other outcome. This covers a table whose rows are partly refused.

## Helpers

- A step line inside a helper's body follows the caller's step as a sibling and stays open after the
  helper returns.
- `When.helper('I insert {amount} coins', (amount: number) => …)`, and `Given.helper` and
  `Then.helper` likewise, wraps the function: each call is a step that closes when the call returns
  or its promise settles, and nests inside an open step of the same phase. `{amount}` names a
  parameter. Removing Given.js unwraps it to the function.

## Vocabulary and tags

- **Narrate in glossary vocabulary.** Reference terms through handles in step text, like
  ``When`${Pg.Guest} ${Pg.book.s} a ${Pg.Room.l}`;`` (see [glossaries.md](glossaries.md)). Use
  `.l` in the middle of a sentence and the bare handle at its start, `.s` for a regular plural or
  verb -s. Pick a term for its meaning, not its word.
- **The code speaks the language too.** Each referenced term should show up in the names of the
  code the step runs. A step naming `Reservation` over code that only knows `Booking` is language
  drift: rename one side.
- **Keep tags separate from the glossary**, and expect few: `scenario({ tags: ['validation'] })`
  carries what the glossary can't, such as behavior or mechanism, across modules.

## Keeping it truthful

Step text may abstract, but it must never overstate.

- **A value in the text must match the code.** Interpolate a value the code takes from a constant
  (``Given`a batch of ${BATCH_SIZE} rows`;``), so the text can't go stale.
- **In a parameter table, every step holds for every row**, a `Given` too.
- **Everything a `Then` claims must be asserted after it**, on a value the code under test produced.
- **What the `When` names must be what its code calls.** A `When` whose text reads like arrangement
  while its code also performs the action hides the action.
- **"Each", "every", "both" and "all" are claims about every item.** Assert them all, or narrow the
  text.
- **Mark a scenario written before its implementation with `test.fails`.** It reports as an expected
  failure, and fails the run once it passes, so you remember to remove the mark.
- **Stale narration is a stale assertion.** When a change touches a step's code, re-read the step's
  text and the title in the same edit.
- **When narration and code disagree, the narration isn't automatically wrong.** The code may check
  something weaker than the text states. Then fix the code and keep the words.
