# Writing scenarios

When you mark a test with `scenario()`, the goal is a report that reads as a truthful behavioral
spec. The narration lint (`references/lint.md`) checks the structural part of these rules, such as a
scenario without a `When`; the rules about a step's code have no check yet.

```ts
test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.buy();
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
});
```

A step is a statement of its own. It opens when its line runs and stays open until the next step
opens, or until the test, hook or helper that opened it ends. The statements in between are the
step's code. Code before the first step belongs to no step. Only a test with `scenario()` is in the
report: a step in any other test records nothing, and Given.js warns once.

## What to mark

- **Convert behavior, not plumbing.** Mark tests that assert a rule, such as a calculation, a
  validation or a dispatch decision. Leave trivial getters, constructors and serialization
  round-trips as plain tests. They add noise to the report, not behavior.
- **One scenario per rule, not per branch.** Write the title the way the report's readers know the
  rule: as a call they make, as an outcome they see (even when code deep inside decides it), or as
  a part the glossary names. Then mark a test that proves that title. An outcome needs a test that
  runs the system, with one exception in the next bullet. A call or a named part needs its own
  test. If several tests prove the rule, pick the one whose `When` calls the deciding code most
  directly, so a reader who opens the test finds the implementation quickly. Leave the edge cases
  as plain tests. A user-visible rule you add or change needs its scenario, or the report never
  shows it.
- **Each layer narrates what it decides.** A caller's scenario states only what the caller decides:
  the inputs it passes, how it handles a failure, what it writes, its exit status. Callers of a
  shared function don't each repeat its rule. A rule decided deep inside the code may still be
  narrated in a unit test of that code, as one scenario or a parameter table, because running the
  whole system for every case is slow. In that case, another scenario must run the system through
  the same code and show its effect for at least one input.
- **Sibling scenarios of one rule are one table.** Merge sibling scenarios into one `test.for`
  scenario (read [parameter-tables.md](parameter-tables.md) first) when they share their steps and
  vary one arrangement, or when their titles negate each other ("the reviewer confirms, so it is
  rejected" and "the reviewer declines, so it is accepted"). Plain tests of the rule that fit its
  steps become rows. Before you merge or delete a scenario, account for everything only it had:
  - An assertion: keep it, or name the scenario that still makes it.
  - An input the table holds fixed: a booking in another building is not just another "no clash"
    row.
  - A step that holds a term's last term ref.

## Scenario titles

Readers scan titles first, often without the steps: in the report's list, in Markdown headings, in
a diff.

- **A title states the rule** in plain words and the present tense: subject, verb, outcome. Avoid
  compressed phrasing ("a stay its guest cut short bills no night it skipped") and metaphors ("sits
  out"). An example with personas still states its rule: "A paid booking is confirmed to every
  guest", not "Carol completes the booking". A reader must understand the title without its steps.
  Aim for 60 to 70 characters and move detail into the steps.
- **A title is a heading.** Use sentence case and no trailing period. A code identifier at the start
  keeps its case. When the title starts with a term ref, use the capitalized form
  (`${terms.Guest}`). Steps stay lowercase, because each one continues its keyword's sentence. Leave status out
  of the title ("planned feature", "failing"): `test.fails`, `test.skip` and `test.todo` show in the
  report.
- **Don't format unless asked.** Put a code identifier in a code span (`` `test.extend` ``); leave
  bold and italic to the user. Titles and steps render `**bold**`, `*italic*` and `` `code` ``.
  Underscores never format. Markdown is read only in the text beside a substitution or a `$name`
  placeholder, so a span around one fails: keep the markers inside the plain text next to it.
- **Statements only.** No questions, and no phrases like "how much detail is recorded" next to
  statements. A table's title states the rule its rows decide: "Open alerts of any tool suppress,
  dismissed ones only of the same tool", not "Which alert may suppress". It doesn't list the rows,
  because the table shows them.
- **No implementation words.** Error class names, function arguments and internal flags belong in
  the steps. Name a domain concept with its glossary term. If the glossary doesn't have your word,
  check whether it has the same concept under another name. If it doesn't, the glossary may be
  missing a term: propose it, and ask the user before you add it.
- **Two titles never state the same rule.** This usually happens when a unit test and an
  integration test cover one rule. Keep the scenario on the test that proves the title (see
  [one scenario per rule](#what-to-mark)). Give the other test a title that names what its own
  layer decides, or remove its `scenario()` and its steps.
- **Term refs in a title.** Write the title as a template literal in the `test(…)` call and name the
  term through its handle, as in a step: `` `A ${terms.guest} can cancel until noon` ``. The runner
  prints it as plain text. Any other value, such as a constant, is text too, and a title in a variable
  shows no term refs.
- **Row keys in a title.** A `test.for` title names them with Vitest's own `$name`
  (`'Brew a $cupSize ml cup'`). A property path such as `$order.total` is refused, and so is a dot
  right after a key (`$euros.`), which Vitest reads as one. A Boolean prints as `true` or `false`, so
  state the rule instead of wording the flag. Put text of your own between a constant (`${MAX}`) and a
  `$name`, or the cases may not merge, with a warning. A Playwright loop's title names them with
  `${euros}`; see `playwright.md`.

## Phase structure

- **Every step maps to code that matters.** `Given` arranges, `When` performs the one call under
  test, and `Then` asserts its result. Never write a placeholder step, a step line followed directly
  by the next one. A step with no code is a lie in the report, so delete it. The one exception is a `When`
  right before a `Then` whose check catches the call's error, as `toThrow` and `rejects` do (see
  [Expected errors](#expected-errors)).
- **Put the call under test after `When`, not inside the `Then`'s assertion.** Write
  ``When`I check out`; const total = cart.checkout();`` and then
  ``Then`the total is 12`; expect(total).toBe(12);``, not
  ``Then`the total is 12`; expect(cart.checkout()).toBe(12);``.
- **One outcome per `Then`.** When an action has two independent outcomes, such as a return value
  _and_ a state change, give each its own `Then`. A `Then` text that needs an "and" is two steps
  written as one.
- **When building the object _is_ the action under test, `When` builds it and `Given` shows only the
  input.** This applies when a scenario asserts a property of a freshly loaded, parsed or built
  object (`new Order(lines)` computes its total, `parse(doc)` yields all rows). The `Given` holds the
  raw input and, when useful, `attach`es it. The `When` runs the constructor, and the `Then` asserts
  on the result. A `Given` that both arranges the input _and_ builds the object under test is the
  most common missed `When`.
- **Two phases are fine when honest, but rarer than they look.** If the assertion inspects a _static
  property of the arranged state_, not the return value of an action, then `Given` + `Then` is
  truthful. Don't invent a `When` for it. Likewise, a pure "constructing X throws" check needs no
  `Given`.
- **Steps do not nest.** Each step line closes the one before it, in a function the test calls too
  (see [Helpers and nested steps](#helpers-and-nested-steps)).

## Arrangement

- **Show the arrangement as a `Given`. Don't hide it in the `When` or the assertion.** When the
  action uses a module constant or a value built on the fly (a document string, a path, a list of
  rows), bind it after a `Given` line. Don't pass it as a literal into the `When`, the `Then` or the
  `toThrow` call.
  - Setup calls that change state (inserting credit, seeding a database) are arrangement too. A
    scenario with two `When` steps usually hides an arrangement in the first one.
- **Setup in hooks and fixtures narrates too.** A `Given` in a `beforeEach` hook or a `test.extend`
  fixture records in each test it runs for, and lasts until the next step or the end of the hook or
  fixture setup. Only `Given` steps are allowed before the body, and a step after it, in an
  `afterEach` hook or a fixture's teardown, fails the run. `beforeAll` hooks and the rest differ by
  runner: see `vitest.md` or `playwright.md`.
- **Decide a fixture's `Given` by what it holds.** Ask: would you write a `Given` for this value if
  you built it inline? A domain value the scenario is about, such as an actor or a document it acts
  on, is arrangement: put a `Given` line in the fixture or hook that builds it. Infrastructure (a
  temp directory, a connection, a mock server) stays unnarrated. Either way, the arrangement reads
  the same whether the scenario builds it inline or gets it from a fixture.
- **A row value can be a `Given` too.** Its column already shows in the parameter table. When the
  reader should see it named up front as an arrangement, narrate it in a `Given` line
  (``Given`an order for a ${cupSize} ml cup`;``).
- **Attach the concrete artifact a step can only describe.** When a step handles a multi-line value
  that its text can only summarize, such as a source document, a config snippet or a rendered
  result, `attach('label', text)` it to that step. A string attaches as text, the bytes
  of an image as that image, anything else as JSON.
  - **An input document goes on the `Given` that arranges it. An output document goes on the `Then`
    that checks it.** Output is the case people miss most. The assertions only sample the result,
    so the attachment is the only place where a reader sees all of it.
  - **Attach documents, not object dumps.** Skip the attachment when the step text or the parameter
    table already shows the value, or when the artifact is too big to read inline, like a full HTML
    page. The exception is a real before and after: when a step reduces a rich input to a small
    output, attaching the input lets a reader check a claim like "only the first line survives".
  - **Attach an image of what a reader has to see**, such as a rendered page or a chart: a
    screenshot shows at a glance what the page's HTML hides.
  - Across a table's cases, an attachment whose content varies becomes a column, headed by its
    label.
  - **Attach content that is the same on every run.** A timestamp or a generated ID shows the
    scenario as changed in every delta report. Use `vi.useFakeTimers()` or a fixed clock, and a
    seeded ID generator. For a value the test can't control, replace the varying part with a fixed
    placeholder before attaching. An image counts as changed when any byte differs: before a
    screenshot, freeze the time and turn animations off.

## Expected errors

- **Narrate an expected error with a `When` and a `Then` on two lines, before the check.** `toThrow`, or
  `rejects` for a promise, makes the call to catch its error, so the `When` has no code of its own:
  ```ts
  When`a customer tries to buy a coffee`;
  Then`the machine reports it is sold out`;
  expect(() => machine.buy()).toThrow('sold out');
  ```
  - **Write the `then` as a real outcome.** Name the error. When the `toThrow` argument pins a
    specific message, say what it reports in domain terms ("the shortfall amount is reported").
    Never write a bare "it throws".
  - **Check a message with several details in its own `Then`.** Catch the error after the `When`
    (below), then ``Then`the error names the missing column`; expect(message).toContain('…');``.
  - **The pin must be as specific as the `then`.** A `then` that promises details in the message
    (the offender, a suggestion, a file and line) needs a `toThrow` argument that only a message
    with that detail passes. With `toThrow('column')` under "names the missing column", the detail
    can break unnoticed. An alternation (`toThrow(/odd|dangling|ends/)`) is only as strong as its
    weakest branch, so pin the detail that tells sibling refusals apart.
- **When whether it throws is the outcome, catch the error after the `When`.** This covers a table
  whose rows are partly refused (`toThrow` can't narrate a refusal per row) and a
  scenario showing that a call returns normally. Assert the caught error like any other outcome:
  ```ts
  When`the ${terms.guest} books ${nights} nights`;
  let refusal = '';
  try {
    book(room, nights);
  } catch (error) {
    refusal = String(error);
  }
  Then`the booking ${accepted ? 'is accepted' : 'is refused'}`;
  expect(refusal === '').toBe(accepted);
  Then`a refusal names the minimum stay`;
  expect(refusal.includes('minimum stay')).toBe(!accepted);
  ```
  Keep `toThrow` for a scenario where every row is refused. "It returns normally" is
  usually the weak half of a rule: when the code does something instead, such as logging a warning
  or writing an empty output, assert that.

## Helpers and nested steps

- **A function that narrates holds its step lines itself.** Its substitutions name its parameters:
  ```ts
  function insertCoins(amount: number) {
    When`I insert ${amount} coins`;
    machine.insert(amount);
  }
  ```
- **Write no step line for the call in the test.** The function records the step, so a line right
  before the call is a step without code. Its step stays open after it returns: start the test's own
  code after the call with a step line.
- **The report shows one list of steps.** A step line in a function is the next step of that list, never
  a child of the step before it. When an action has several parts, write one step line for the whole
  action, or one of the same phase for each part a reader needs. Don't imitate nesting in the text
  ("- insert a coin").
- **To group a step's actions in Playwright's report and trace**, use Playwright's own `test.step` with
  the step line inside: see "Nested steps" in `playwright.md`. Vitest has no counterpart.

## Vocabulary and tags

- **Narrate in glossary vocabulary.** Reference terms through handles in step text, like
  ``When`a ${terms.room} is booked`;`` (see [glossaries.md](glossaries.md)). They then render as
  kind-colored words and feed the Glossary tab's per-term filter. Use the lowercase key in the
  middle of a sentence and the capitalized one at its start (with a code glossary, `.l` and the bare
  handle). Use `.s` for a regular plural or verb -s. Pick a term for its meaning, not its word: a
  term ref whose definition isn't what the sentence means sends the reader to the wrong row. (Skip
  this rule if the project has no glossary yet.)
- **The code speaks the language too.** Each referenced term should show up in the names of the
  step's code: in the statements after it, and in the names of the code they call directly.
  `Room type` over a `RoomType` class matches by design, since term names are natural language. But
  `${terms.reservation}` over code that only knows `Booking` is language drift, so rename one side.
- **Keep step text short.** A step with two or three term refs reaches your line-length limit fast.
  Split detail into further steps instead of one long sentence.
- **Keep tags separate from the glossary.** A tag that repeats a term is redundant; filter by the
  term instead. Watch for a tag that names a feature area the glossary covers under another word
  (`billing` on scenarios that reference `Invoice`).
- **Expect few tags.** `scenario({ tags: ['validation'] })` carries only what the glossary can't:
  behavior (`validation`) and mechanism (`parametrization`). A tag must cut across modules, because
  a tag used in only one test file repeats the file grouping. It must also stay on a minority of the
  suite: `happy-path` on most scenarios filters nothing. Once you use a tag, put it on every
  scenario it describes, or filtering by it will miss some. The report's tags are `scenario()`'s,
  not Vitest's own `tags` option. Under Playwright they are Playwright tags too.
- **A work-item tag marks one piece of work.** `ticket/ABC-123` or `spec/<slug>` means "added by
  this piece of work", not "describes this behavior": it need not cut across modules, and other
  scenarios of the same behavior need not carry it. A `/` nests a tag: the report's Tags sidebar
  files `ticket/ABC-123` under a `ticket` heading.

## Keeping it truthful

Step text may abstract, but it must never overstate.

- **A value in the text must match the code.** A quantity, date or amount you narrate is a claim
  about the data the step actually holds. "three copies" over `catalog = { Dune: 1 }` is a lie, even
  when every assertion passes. Interpolate a value the code takes from a constant
  (``Given`a batch of ${BATCH_SIZE} rows`;``), so the text can't go stale when the constant changes.
- **In a parameter table, every step holds for every row**, a `Given` too. A clause that is true
  for only some rows belongs in a column or a Boolean phrase pair.
- **Everything a `Then` claims must be asserted after it.** A `Then` that says "…and recorded in the
  ledger" without such an assertion describes behavior nobody checked. Assert it, or drop the
  clause. A `Then` that sets the value it asserts, or asserts a constant, checks nothing. The
  asserted value must come from the code under test, in a form that can show the claim: an order is
  asserted nowhere when the data keeps the two parts in separate fields.
- **A stub that throws when called checks nothing.** The code under test may catch its error and
  fall back to the very outcome the `Then` expects. To show a collaborator is never called, use a
  `vi.fn()` and assert `expect(collaborator).not.toHaveBeenCalled()` after the `Then`.
- **What the `When` names must be what its code calls.** Narrate the action the step performs, not
  the one the scenario is loosely about. A common mistake: the `When` text reads like more
  arrangement, but its code arranges _and_ makes the call the `Then` reports. The action then
  appears nowhere in the report. Move the setup into a `Given`.
- **"Each", "every", "both" and "all" are claims about every item.** A `Then` or scenario title with
  one of these words must assert every item it covers. "Each slot becomes a term ref", backed by
  assertions on two of three slots, overstates. Assert them all, or narrow the text to what is
  checked.
- **Mark a scenario written before its implementation with `test.fails`.** It reports as an expected
  failure, with its steps and error. Once it passes, it fails the run, so you remember to remove the
  mark.
- **Stale narration is a stale assertion.** When a change touches a step's code, re-read the step's
  text and the scenario title in the same edit, and update them if the behavior changed.
- **When narration and code disagree, the narration isn't automatically wrong.** The text may state
  the intended behavior while the code checks something weaker, or passes for a different reason.
  Then you have found a broken test: fix the code and keep the words. Weakening the narration to
  match turns a bad test into a spec that only looks truthful. Ask whether the test would fail if
  the title's promise were broken.
