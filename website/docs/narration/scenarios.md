---
title: Scenarios & steps
---

# Scenarios & steps

A narrated test uses two things: `scenario()` among its arguments, which puts the test in the
report, and the step lines `Given`, `When` and `Then`, which describe what it does.

## `scenario()`

`scenario({ tags, groupCases })`

Only tests with `scenario()` appear in the report. Mark the tests that state behavior, and leave
plumbing, such as trivial getters, constructors and round-trips, as plain tests.

`scenario()` returns Vitest test options, so it takes the place of the options argument; spread it
to combine it with others:

```ts
test('Brewing takes a minute', { ...scenario(), timeout: 10_000 }, () => {
  // …
});
```

Call `scenario()` in each test's own options. The report shows a scenario at the line of its
`scenario()` call, so one that no test call takes, such as one bound to a variable that several
tests share, fails its file.

- `tags` takes any string, or a list of them. Use `/` to nest tags in the report's Tags sidebar:
  `ticket/ABC-123` appears under a `ticket` heading. Tags only affect the report; they are not
  Vitest's own `tags` option.
- `rows` names the rows of a `test.for` scenario; see [Parameter tables](./parameter-tables.md#rows).
- `groupCases: false` turns off grouping for a `test.for` scenario; see
  [Parameter tables](./parameter-tables.md#declining-the-merge).

The title is Vitest's own test name. It can use [bold, italic and code](./step-text.md#formatting),
[row keys](./parameter-tables.md#scenario-titles) and [term refs](./glossary.md#term-refs).

## `Given` / `When` / `Then`

A step is a line of its own: a tagged template, or a call with a plain string.

```ts
Given`an empty cart`;
const cart: string[] = [];
When`I add an item`;
cart.push('coffee');
Then('the cart has one item');
expect(cart).toHaveLength(1);
```

A step opens when its line runs and stays open until the next step opens, or until the test, hook
or helper that opened it ends. The statements in between are the step's code; code before the first
step belongs to no step. Each step line closes the one before it; see [Nested steps](#nested-steps).

### Choosing the phase

Choose the phase by what the code does:

- `Given` sets things up. This includes setup calls that change state, like `#!ts machine.insert(200)` or
  seeding a database.
- `When` performs the one action under test.
- `Then` only checks the outcome.

The [narration lint](../reference/narration-lint.md) reports a passed scenario that is missing one
of the phases. The rest of these rules nothing checks for you yet; the [agent skills](../ai-agents.md)
teach them to an agent.

### Steps outside a scenario

A step in a test without `scenario()` records nothing, and Given.js warns once with a
`GivenJsWarning`. A step outside any test, such as at a module's top level or in a promise that
outlived its test, records nothing and warns too.

### In hooks and fixtures

Setup is narrated where it happens:

- A `Given` in a `beforeEach` hook or a `test.extend` fixture records in each test it runs for, and
  lasts until the next step or the end of the hook or the fixture's setup.
- A `Given` in a `beforeAll` hook is recorded once and leads every scenario of its `describe` block,
  outermost block first.

```ts
beforeEach(() => {
  Given`a coffee machine with 10 coffees`;
  machine = { coffees: 10, price: 2 };
});
```

Only `Given` steps are allowed before the body. A step in `afterEach`, `afterAll`,
`aroundEach`, `onTestFinished` or a fixture's teardown throws.

Given.js records one test at a time per worker, so a concurrent scenario fails the run. Where
`describe.concurrent` or Vitest's `sequence.concurrent` makes it one, set `concurrent: false` on the
test, and on the `describe` blocks around it.

### On helper functions

A function that narrates holds step lines of its own, whose substitutions name its parameters:

```ts
function insert(amount: number) {
  When`I insert ${amount} coins`;
  machine.insert(amount);
}
```

- **The call records the step**, so write no step line for it in the test. One right before the call
  would have no code of its own.
- **The step stays open after the function returns**, until the next step line. Start the test's own
  code after the call with a step line.
- **Functions that call each other** record their steps in the order they run.

### Nested steps

The report shows a scenario's steps as one list. A step line inside a function, or inside a function
that one calls, is the next step of that list and not a child of the step before it. When an action
has several parts, choose what a reader needs:

- **The action alone:** write one step line for it and leave its parts to the code.
- **Its parts too:** give each part a step line of the same phase.

```ts
function placeOrder(coffees: number) {
  When`I order ${coffees} coffees`;
  const order = machine.order(coffees);
  When`I pay for the order`;
  machine.pay(order);
}
```

Under Playwright, its own `test.step` nests the actions of a step in Playwright's report and trace
viewer, with the step line inside. See [Playwright](../playwright.md#nested-steps).

## Expected errors

To check an error, `toThrow` or `rejects` makes the call itself. Write the `When` and the `Then` one
after the other, before that check:

```ts
test('Sold out is rejected', scenario(), () => {
  Given`a machine that has sold its last coffee`;
  machine.coffees = 0;
  When`a customer tries to buy a coffee`;
  Then`the machine reports it is sold out`;
  expect(() => machine.buy()).toThrow('sold out');
});
```

## Errors

A scenario gets the status `error` (⚠) when the test reached no verdict on the behavior it checks:

- a `beforeEach` or `beforeAll` hook failed before the body ran;
- the body passed, and an `afterEach` hook or a fixture's teardown failed after it, or an
  `expect.soft` in a hook before it.

Vitest sets a fixture up as part of the body, so a failure there counts as the body's, unless a
`beforeEach` hook uses the fixture first.

A failure in the body stays `failed`, even when a teardown fails after it. A test Vitest retries
reports its last attempt.

## Skipped tests and expected failures

Vitest's own modifiers work as usual: `test.skip`, `test.only` and `test.todo`. `test.fails` reports
an expected failure: the report keeps its steps up to where it broke, and the error that broke it,
and doesn't count it as failing. If only a hook or a fixture's teardown failed, the status is `error`
here too.

The main use is a scenario written ahead of its implementation, as an executable statement of
planned behavior. Once it starts passing, the run fails, so the mark comes off.
