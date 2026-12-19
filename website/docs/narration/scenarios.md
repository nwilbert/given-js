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

- `tags` takes any strings. Use `/` to nest tags in the report's Tags sidebar: `ticket/ABC-123`
  appears under a `ticket` heading. Tags only affect the report; they are not Vitest's own `tags`
  option.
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
step belongs to no step. Steps don't nest in a test body: each step line closes the one before it.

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
`onTestFinished` or a fixture's teardown throws, and one in an `aroundEach` hook records nothing and
warns.

Given.js records one test at a time per worker: a scenario that runs at once with another test,
under `test.concurrent` or in a `describe.concurrent` block, fails the run.

### On helper functions

A step line inside a helper is a statement like any other: it follows the caller's step as a
sibling and stays open after the helper returns, until the caller's next step.

`When.helper(text, fn)`, and `Given.helper` and `Then.helper` likewise, wraps a function instead.
Each call is a step that closes when the call returns or its promise settles:

```ts
const insert = When.helper('I insert {amount} coins', (amount: number) => {
  machine.insert(amount);
});
```

`{amount}` names a parameter of the function, which must not be destructured. Called while a step of
the same phase is open, the helper's step nests inside it. To take Given.js out, you unwrap it
to the function.

## Expected errors

Sometimes one call is both the action and the thing you check, most often when you expect an error.
``#!ts When`…`.Then`…`;`` records a `when` around the call and its check, and a sibling `then` once the
`when` closes without an error:

```ts
test('Sold out is rejected', scenario(), () => {
  Given`a machine that has sold its last coffee`;
  machine.coffees = 0;
  When`a customer tries to buy a coffee`.Then`the machine reports it is sold out`;
  expect(() => machine.buy()).toThrow('sold out');
});
```

If the `when` ends with an error, only the `when` is recorded, and the test fails as usual.

## Errors

A scenario gets the status `error` (⚠) when the test reached no verdict on the behavior it checks:

- a `beforeEach` or `beforeAll` hook, or a fixture's setup, failed before the body ran;
- the body passed, and an `afterEach` hook or a fixture's teardown failed after it.

A failure in the body stays `failed`, even when a teardown fails after it. A test Vitest retries
reports its last attempt.

## Skipped tests and expected failures

Vitest's own modifiers work as usual: `test.skip`, `test.only` and `test.todo`. `test.fails` reports
an expected failure: the report keeps its steps up to where it broke, and the error that broke it,
and doesn't count it as failing.

The main use is a scenario written ahead of its implementation, as an executable statement of
planned behavior. Once it starts passing, the run fails, so the mark comes off.
